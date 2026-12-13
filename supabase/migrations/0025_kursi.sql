-- Cek kursi kosong live (Zaky, 13 Des 2026): staff menandai meja terisi/kosong di app,
-- tamu melihat denahnya di halaman publik /kursi tanpa login (untuk bio Instagram / Google Maps).
-- Denah (area + meja + jumlah kursi + posisi) diatur admin di menu Kursi > Atur denah.
-- Halaman publik hanya membaca lewat fungsi kursi_publik(): label meja, jumlah kursi, kursi terisi, jam update.
-- Tidak ada nama staff atau data lain yang keluar. Aman dijalankan dua kali.

create table if not exists seat_zones (
  id serial primary key,
  name text not null,
  cols int not null default 6 check (cols between 1 and 12),
  rows int not null default 4 check (rows between 1 and 20),
  sort int not null default 0
);

create table if not exists seat_tables (
  id serial primary key,
  zone_id int not null references seat_zones (id) on delete cascade,
  label text not null,
  -- kotak / bulat / sofa / bar = meja dengan kursi; penanda = kasir, pintu, dll (tanpa kursi).
  shape text not null default 'kotak' check (shape in ('kotak', 'bulat', 'sofa', 'bar', 'penanda')),
  seats int not null default 2 check (seats between 0 and 30),
  x int not null default 1 check (x between 1 and 12),
  y int not null default 1 check (y between 1 and 20),
  w int not null default 1 check (w between 1 and 12),
  h int not null default 1 check (h between 1 and 20),
  occupied int not null default 0 check (occupied >= 0 and occupied <= seats),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

-- Satu baris: kafe sedang buka atau tutup (staff yang mengubah), dan kapan terakhir ada update.
create table if not exists seat_status (
  id int primary key default 1 check (id = 1),
  is_open boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
insert into seat_status (id) values (1) on conflict do nothing;

alter table seat_zones enable row level security;
alter table seat_tables enable row level security;
alter table seat_status enable row level security;

drop policy if exists "staff read zones" on seat_zones;
create policy "staff read zones" on seat_zones for select to authenticated using (true);
drop policy if exists "admins write zones" on seat_zones;
create policy "admins write zones" on seat_zones for all to authenticated using (is_admin()) with check (is_admin());

drop policy if exists "staff read seat tables" on seat_tables;
create policy "staff read seat tables" on seat_tables for select to authenticated using (true);
drop policy if exists "admins write seat tables" on seat_tables;
create policy "admins write seat tables" on seat_tables for all to authenticated using (is_admin()) with check (is_admin());

drop policy if exists "staff read seat status" on seat_status;
create policy "staff read seat status" on seat_status for select to authenticated using (true);

-- Staff hanya boleh mengubah jumlah kursi terisi, bukan denahnya.
create or replace function kursi_set_terisi(p_table int, p_occupied int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Silakan masuk lagi.'; end if;
  update seat_tables
     set occupied = greatest(0, least(seats, p_occupied)), updated_at = now(), updated_by = auth.uid()
   where id = p_table;
  update seat_status set updated_at = now(), updated_by = auth.uid() where id = 1;
end $$;

-- Tombol "Kosongkan semua" (misal saat tutup) dan "Kafe buka/tutup".
create or replace function kursi_kosongkan_semua() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Silakan masuk lagi.'; end if;
  update seat_tables set occupied = 0, updated_at = now(), updated_by = auth.uid() where occupied <> 0;
  update seat_status set updated_at = now(), updated_by = auth.uid() where id = 1;
end $$;

create or replace function kursi_set_buka(p_open boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Silakan masuk lagi.'; end if;
  update seat_status set is_open = p_open, updated_at = now(), updated_by = auth.uid() where id = 1;
  if not p_open then update seat_tables set occupied = 0 where occupied <> 0; end if;
end $$;

-- Yang boleh dilihat publik saja. Dipanggil halaman /kursi tanpa login.
create or replace function kursi_publik() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'open', (select is_open from seat_status where id = 1),
    'updated_at', (select updated_at from seat_status where id = 1),
    'zones', coalesce((select json_agg(json_build_object('id', id, 'name', name, 'cols', cols, 'rows', rows) order by sort, id) from seat_zones), '[]'::json),
    'tables', coalesce((select json_agg(json_build_object(
        'id', id, 'zone_id', zone_id, 'label', label, 'shape', shape, 'seats', seats,
        'x', x, 'y', y, 'w', w, 'h', h, 'occupied', occupied) order by id) from seat_tables), '[]'::json)
  )
$$;

revoke all on function kursi_set_terisi(int, int) from public, anon;
revoke all on function kursi_kosongkan_semua() from public, anon;
revoke all on function kursi_set_buka(boolean) from public, anon;
grant execute on function kursi_set_terisi(int, int) to authenticated;
grant execute on function kursi_kosongkan_semua() to authenticated;
grant execute on function kursi_set_buka(boolean) to authenticated;
grant execute on function kursi_publik() to anon, authenticated;

-- Denah awal dari sketsa Zaky (13 Des 2026): Indoor, Teras, Outdoor Depan, Outdoor Belakang.
-- Angka di sketsa (2, 4) dibaca sebagai bangku untuk 2/4 orang. Ubah di app (Meja > Atur denah) kalau ada yang kurang pas.
do $$
declare zi int; zt int; zd int; zb int;
begin
  if exists (select 1 from seat_zones) then return; end if;
  insert into seat_zones (name, cols, rows, sort) values ('Indoor', 6, 3, 1) returning id into zi;
  insert into seat_zones (name, cols, rows, sort) values ('Teras', 6, 2, 2) returning id into zt;
  insert into seat_zones (name, cols, rows, sort) values ('Outdoor Depan', 8, 2, 3) returning id into zd;
  insert into seat_zones (name, cols, rows, sort) values ('Outdoor Belakang', 6, 1, 4) returning id into zb;
  insert into seat_tables (zone_id, label, shape, seats, x, y, w, h) values
    (zi, 'Sofa 1', 'sofa', 2, 1, 1, 2, 1),
    (zi, 'Sofa 2', 'sofa', 2, 1, 2, 2, 1),
    (zi, 'Sofa 3', 'sofa', 2, 1, 3, 2, 1),
    (zi, 'Meja Besar', 'kotak', 4, 4, 1, 2, 2),
    (zi, 'Meja 2', 'kotak', 2, 4, 3, 2, 1),
    (zt, 'Kursi Teras', 'bar', 3, 1, 1, 3, 2),
    (zt, 'Meja Teras', 'kotak', 4, 5, 1, 2, 2),
    (zd, 'Depan 1', 'kotak', 6, 1, 1, 2, 1),
    (zd, 'Depan 2', 'kotak', 3, 3, 1, 2, 1),
    (zd, 'Depan 3', 'kotak', 3, 5, 1, 2, 1),
    (zd, 'Depan 4', 'kotak', 6, 1, 2, 2, 1),
    (zd, 'Depan 5', 'kotak', 3, 3, 2, 2, 1),
    (zd, 'Depan 6', 'kotak', 3, 5, 2, 2, 1),
    (zd, 'Depan 7', 'kotak', 2, 7, 1, 2, 1),
    (zd, 'Depan 8', 'kotak', 2, 7, 2, 2, 1),
    (zb, 'Belakang 1', 'kotak', 4, 1, 1, 2, 1),
    (zb, 'Belakang 2', 'kotak', 2, 3, 1, 2, 1),
    (zb, 'Belakang 3', 'kotak', 2, 5, 1, 2, 1);
end $$;
