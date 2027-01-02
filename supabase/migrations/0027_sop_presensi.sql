-- SOP presensi baru (Zaky, 31 Des 2026; berlaku 2 Jan 2027). Run after 0015_absensi.sql and 0018_jadwal_shift.sql.
-- Safe to run again. If 0015 is ever run again, run this file again afterwards (0015 puts back the old rule).
--   1. Clock in and clock out each need a selfie taken live in the app (front camera). Photos are private:
--      only admins can open them (Absen > Rekap absensi).
--   2. Clock in only on a day the schedule (Jadwal) has you on pagi or malam, from 30 minutes before the shift
--      starts until it ends. Clock out until 6 hours after the shift ends (malam: 04.30). A shift swap only works after the
--      admin changes the schedule. Days with no schedule for anyone (month not uploaded yet) stay open as before.

-- 1. Where the selfies live: <date>/<random>.jpg, and the date folder must be today (WIB).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('absen-photos', 'absen-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

drop policy if exists "admins view absen photos" on storage.objects;
create policy "admins view absen photos" on storage.objects for select to authenticated
  using (bucket_id = 'absen-photos' and is_admin());
drop policy if exists "staff add absen photos" on storage.objects;
create policy "staff add absen photos" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'absen-photos'
    and (storage.foldername(name))[1] = to_char((now() at time zone 'Asia/Jakarta')::date, 'YYYY-MM-DD')
  );

alter table attendance add column if not exists in_photo text;
alter table attendance add column if not exists out_photo text;

-- A selfie counts when it was uploaded today into the absen-photos bucket.
create or replace function absen_photo_ok(path text) returns boolean
language sql stable security definer set search_path = public, storage as $$
  select path is not null
    and split_part(path, '/', 1) = to_char((now() at time zone 'Asia/Jakarta')::date, 'YYYY-MM-DD')
    and exists (select 1 from storage.objects o where o.bucket_id = 'absen-photos' and o.name = path)
$$;

-- 2. Minutes after midnight WIB, and each shift's start/end (pagi 07.00-15.00, malam 14.30-22.30).
create or replace function absen_now_min() returns int language sql stable as $$
  select (extract(hour from now() at time zone 'Asia/Jakarta') * 60 + extract(minute from now() at time zone 'Asia/Jakarta'))::int
$$;
create or replace function absen_shift_start(s text) returns int language sql immutable as $$
  select case s when 'pagi' then 7 * 60 when 'malam' then 14 * 60 + 30 end
$$;
create or replace function absen_shift_end(s text) returns int language sql immutable as $$
  select case s when 'pagi' then 15 * 60 when 'malam' then 22 * 60 + 30 end
$$;

-- 3. The clock in/out rule from 0015, plus selfie, schedule and time window.
create or replace function attendance_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  s attendance_settings;
  planned text;
  any_plan boolean;
  now_min int := absen_now_min();
  today date := (now() at time zone 'Asia/Jakarta')::date;
begin
  select * into s from attendance_settings where id = 1;

  if tg_op = 'INSERT' then
    if s is null then raise exception 'Lokasi Rasi Aksara belum diatur. Minta admin mengaturnya di Absen > Rekap.'; end if;
    if new.in_lat is null or new.in_lng is null then raise exception 'Lokasi HP tidak terbaca.'; end if;
    if not absen_photo_ok(new.in_photo) then raise exception 'Selfie clock in belum terkirim. Foto ulang lalu coba lagi.'; end if;
    new.user_id := auth.uid();
    new.username := (select case when email like '%@rasiaksara.local' then split_part(email, '@', 1) else email end
                     from auth.users where id = auth.uid());
    new.clock_in := now();
    new.work_date := today;

    select exists (select 1 from shift_schedule where work_date = today) into any_plan;
    if any_plan then
      select shift into planned from shift_schedule where work_date = today and username = new.username limit 1;
      if planned is null then raise exception 'Kamu tidak ada di jadwal hari ini. Minta admin menambahkan jadwalmu dulu.'; end if;
      if planned not in ('pagi', 'malam') then
        raise exception 'Jadwalmu hari ini LIBUR. Tukar shift harus diizinkan admin dulu (admin mengubah jadwal).';
      end if;
      new.shift := planned;
    end if;
    if now_min < absen_shift_start(new.shift) - 30 or now_min > absen_shift_end(new.shift) then
      raise exception 'Di luar jam shift %: clock in hanya bisa dari 30 menit sebelum mulai sampai shift selesai.', new.shift;
    end if;

    new.clock_out := null; new.out_lat := null; new.out_lng := null; new.out_accuracy_m := null; new.out_dist_m := null;
    new.out_photo := null;
    new.koreksi := null;
    new.in_dist_m := distance_m(s.lat, s.lng, new.in_lat, new.in_lng);
    if new.in_dist_m > s.radius_m then
      raise exception 'Di luar area Rasi Aksara: % m dari kafe (batas % m).', round(new.in_dist_m), s.radius_m;
    end if;
    return new;
  end if;

  -- A normal clock out: only the out_ location and selfie are sent, the database sets the time.
  if old.clock_out is null and old.out_lat is null and new.out_lat is not null and new.koreksi is not distinct from old.koreksi then
    if s is null then raise exception 'Lokasi Rasi Aksara belum diatur.'; end if;
    if not absen_photo_ok(new.out_photo) or new.out_photo = old.in_photo then
      raise exception 'Selfie clock out belum terkirim. Foto ulang lalu coba lagi.';
    end if;
    -- Loose on purpose (Zaky 2 Jan 2027: photo sessions, overtime): until 6 hours after the shift ends,
    -- past midnight for malam (04.30).
    if now() > ((old.work_date::timestamp + make_interval(mins => absen_shift_end(old.shift) + 360)) at time zone 'Asia/Jakarta') then
      raise exception 'Clock out hanya bisa sampai 6 jam setelah shift selesai. Minta admin mengisi jam keluarmu.';
    end if;
    new.out_dist_m := distance_m(s.lat, s.lng, new.out_lat, new.out_lng);
    if new.out_dist_m > s.radius_m then
      raise exception 'Di luar area Rasi Aksara: % m dari kafe (batas % m).', round(new.out_dist_m), s.radius_m;
    end if;
    new.clock_out := now();
    new.id := old.id; new.user_id := old.user_id; new.username := old.username; new.work_date := old.work_date;
    new.shift := old.shift; new.clock_in := old.clock_in; new.in_lat := old.in_lat; new.in_lng := old.in_lng;
    new.in_accuracy_m := old.in_accuracy_m; new.in_dist_m := old.in_dist_m; new.in_photo := old.in_photo; new.created_at := old.created_at;
    return new;
  end if;

  -- Anything else is a correction (e.g. a forgotten clock out), which only admins may make.
  if not is_admin() then raise exception 'Absensi yang sudah tercatat tidak bisa diubah. Hubungi admin.'; end if;
  return new;
end $$;

-- Check: should show one row, absen-photos.
select id, public from storage.buckets where id = 'absen-photos';
