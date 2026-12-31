-- Tukar shift lewat app (Zaky, 31 Des 2026). Run after 0018_jadwal_shift.sql. Separate from 0027; either order.
-- Safe to run again.
-- Flow: staff A asks to swap one day with staff B -> B agrees in the app -> the owner/admin approves -> both
-- people's schedule cells for that day are exchanged (so the absen lock follows the new shifts).
-- All changes go through the functions below; nobody writes the table directly.

create table if not exists shift_swaps (
  id bigint generated always as identity primary key,
  work_date date not null,
  from_user text not null,          -- who asked (login username)
  from_shift text not null,         -- their shift that day when they asked
  to_user text not null,            -- the teammate
  to_shift text not null,
  alasan text,
  status text not null default 'menunggu_teman'
    check (status in ('menunggu_teman', 'menunggu_owner', 'disetujui', 'ditolak_teman', 'ditolak', 'batal')),
  created_at timestamptz not null default now(),
  teman_at timestamptz,
  decided_by text,
  decided_at timestamptz
);
create index if not exists shift_swaps_date on shift_swaps (work_date);

alter table shift_swaps enable row level security;
drop policy if exists "staff read swaps" on shift_swaps;
create policy "staff read swaps" on shift_swaps for select to authenticated using (true);

create or replace function swap_me() returns text language sql stable security definer set search_path = public as $$
  select case when email like '%@rasiaksara.local' then split_part(email, '@', 1) else email end
  from auth.users where id = auth.uid()
$$;

create or replace function request_swap(p_date date, p_teman text, p_alasan text) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  me text := swap_me();
  mine text; theirs text; new_id bigint;
begin
  if me is null then raise exception 'Silakan masuk lagi.'; end if;
  if p_date < (now() at time zone 'Asia/Jakarta')::date then raise exception 'Tanggal sudah lewat.'; end if;
  if p_teman = me then raise exception 'Pilih teman lain.'; end if;
  select shift into mine from shift_schedule where work_date = p_date and username = me limit 1;
  select shift into theirs from shift_schedule where work_date = p_date and username = p_teman limit 1;
  if mine is null then raise exception 'Kamu tidak ada di jadwal tanggal itu.'; end if;
  if theirs is null then raise exception 'Teman itu tidak ada di jadwal tanggal itu.'; end if;
  if mine = theirs then raise exception 'Shift kalian sama hari itu (%), tidak ada yang ditukar.', mine; end if;
  if exists (select 1 from shift_swaps where work_date = p_date and status in ('menunggu_teman', 'menunggu_owner')
             and (from_user in (me, p_teman) or to_user in (me, p_teman))) then
    raise exception 'Sudah ada permintaan tukar shift yang belum selesai untuk tanggal itu.';
  end if;
  insert into shift_swaps (work_date, from_user, from_shift, to_user, to_shift, alasan)
  values (p_date, me, mine, p_teman, theirs, nullif(trim(p_alasan), '')) returning id into new_id;
  return new_id;
end $$;

-- The teammate agrees or refuses.
create or replace function respond_swap(p_id bigint, p_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare r shift_swaps;
begin
  select * into r from shift_swaps where id = p_id for update;
  if r is null or r.to_user is distinct from swap_me() then raise exception 'Permintaan ini bukan untukmu.'; end if;
  if r.status <> 'menunggu_teman' then raise exception 'Permintaan ini sudah diproses.'; end if;
  update shift_swaps set status = case when p_ok then 'menunggu_owner' else 'ditolak_teman' end, teman_at = now() where id = p_id;
end $$;

-- The one who asked takes it back before the owner decides.
create or replace function cancel_swap(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare r shift_swaps;
begin
  select * into r from shift_swaps where id = p_id for update;
  if r is null or r.from_user is distinct from swap_me() then raise exception 'Permintaan ini bukan milikmu.'; end if;
  if r.status not in ('menunggu_teman', 'menunggu_owner') then raise exception 'Permintaan ini sudah diproses.'; end if;
  update shift_swaps set status = 'batal', decided_at = now() where id = p_id;
end $$;

-- Owner/admin approves (exchanges both schedule cells) or rejects.
create or replace function decide_swap(p_id bigint, p_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare r shift_swaps; a text; b text;
begin
  if not coalesce(is_admin(), false) then raise exception 'Hanya owner/admin yang bisa menyetujui tukar shift.'; end if;
  select * into r from shift_swaps where id = p_id for update;
  if r is null then raise exception 'Permintaan tidak ditemukan.'; end if;
  if r.status not in ('menunggu_teman', 'menunggu_owner') then raise exception 'Permintaan ini sudah diproses.'; end if;
  if p_ok then
    select shift into a from shift_schedule where work_date = r.work_date and username = r.from_user limit 1;
    select shift into b from shift_schedule where work_date = r.work_date and username = r.to_user limit 1;
    if a is distinct from r.from_shift or b is distinct from r.to_shift then
      raise exception 'Jadwal tanggal itu sudah berubah sejak permintaan dibuat. Tolak, lalu minta staff mengajukan ulang.';
    end if;
    update shift_schedule set shift = r.to_shift, updated_by_name = swap_me(), updated_at = now()
      where work_date = r.work_date and username = r.from_user;
    update shift_schedule set shift = r.from_shift, updated_by_name = swap_me(), updated_at = now()
      where work_date = r.work_date and username = r.to_user;
  end if;
  update shift_swaps set status = case when p_ok then 'disetujui' else 'ditolak' end, decided_by = swap_me(), decided_at = now()
    where id = p_id;
end $$;

revoke all on function request_swap(date, text, text), respond_swap(bigint, boolean), cancel_swap(bigint), decide_swap(bigint, boolean) from public, anon;
grant execute on function request_swap(date, text, text), respond_swap(bigint, boolean), cancel_swap(bigint), decide_swap(bigint, boolean) to authenticated;

-- Check: should say 0.
select count(*) from shift_swaps;
