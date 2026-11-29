-- Jadwal shift Desember 2026 (Zaky, 29 Nov 2026). Run after 0019_nama_staff.sql. Safe to run again.
-- Same pattern as November: Jumat-Minggu 3 PAGI + 4 MALAM, nobody off; Senin-Kamis at least 2 PAGI + 3 MALAM;
-- everyone has 1 LIBUR per week (Senin-Kamis). 4 Des PAGI: Kevin, Dinno, Rifky (their request).
-- Rows already there (e.g. changed in the app on Jadwal > Atur jadwal) are kept.
insert into shift_schedule (work_date, name, username, shift, updated_by_name)
select v.d::date, v.n, p.username, v.s, 'jadwal Desember' from (values
  ('2026-12-01','DINNO','malam'), ('2026-12-02','DINNO','pagi'), ('2026-12-03','DINNO','pagi'), ('2026-12-04','DINNO','pagi'), ('2026-12-05','DINNO','malam'), ('2026-12-06','DINNO','malam'),
  ('2026-12-07','DINNO','libur'), ('2026-12-08','DINNO','malam'), ('2026-12-09','DINNO','malam'), ('2026-12-10','DINNO','malam'), ('2026-12-11','DINNO','pagi'), ('2026-12-12','DINNO','pagi'),
  ('2026-12-13','DINNO','pagi'), ('2026-12-14','DINNO','libur'), ('2026-12-15','DINNO','pagi'), ('2026-12-16','DINNO','pagi'), ('2026-12-17','DINNO','malam'), ('2026-12-18','DINNO','malam'),
  ('2026-12-19','DINNO','pagi'), ('2026-12-20','DINNO','malam'), ('2026-12-21','DINNO','libur'), ('2026-12-22','DINNO','pagi'), ('2026-12-23','DINNO','pagi'), ('2026-12-24','DINNO','pagi'),
  ('2026-12-25','DINNO','pagi'), ('2026-12-26','DINNO','pagi'), ('2026-12-27','DINNO','pagi'), ('2026-12-28','DINNO','libur'), ('2026-12-29','DINNO','malam'), ('2026-12-30','DINNO','pagi'),
  ('2026-12-31','DINNO','malam'),
  ('2026-12-01','CANDRA','pagi'), ('2026-12-02','CANDRA','libur'), ('2026-12-03','CANDRA','malam'), ('2026-12-04','CANDRA','malam'), ('2026-12-05','CANDRA','pagi'), ('2026-12-06','CANDRA','pagi'),
  ('2026-12-07','CANDRA','malam'), ('2026-12-08','CANDRA','malam'), ('2026-12-09','CANDRA','libur'), ('2026-12-10','CANDRA','malam'), ('2026-12-11','CANDRA','malam'), ('2026-12-12','CANDRA','pagi'),
  ('2026-12-13','CANDRA','malam'), ('2026-12-14','CANDRA','malam'), ('2026-12-15','CANDRA','malam'), ('2026-12-16','CANDRA','libur'), ('2026-12-17','CANDRA','malam'), ('2026-12-18','CANDRA','malam'),
  ('2026-12-19','CANDRA','pagi'), ('2026-12-20','CANDRA','pagi'), ('2026-12-21','CANDRA','pagi'), ('2026-12-22','CANDRA','pagi'), ('2026-12-23','CANDRA','libur'), ('2026-12-24','CANDRA','malam'),
  ('2026-12-25','CANDRA','malam'), ('2026-12-26','CANDRA','malam'), ('2026-12-27','CANDRA','pagi'), ('2026-12-28','CANDRA','malam'), ('2026-12-29','CANDRA','malam'), ('2026-12-30','CANDRA','libur'),
  ('2026-12-31','CANDRA','pagi'),
  ('2026-12-01','KEVIN','libur'), ('2026-12-02','KEVIN','malam'), ('2026-12-03','KEVIN','malam'), ('2026-12-04','KEVIN','pagi'), ('2026-12-05','KEVIN','malam'), ('2026-12-06','KEVIN','malam'),
  ('2026-12-07','KEVIN','malam'), ('2026-12-08','KEVIN','libur'), ('2026-12-09','KEVIN','pagi'), ('2026-12-10','KEVIN','pagi'), ('2026-12-11','KEVIN','malam'), ('2026-12-12','KEVIN','malam'),
  ('2026-12-13','KEVIN','malam'), ('2026-12-14','KEVIN','malam'), ('2026-12-15','KEVIN','libur'), ('2026-12-16','KEVIN','pagi'), ('2026-12-17','KEVIN','pagi'), ('2026-12-18','KEVIN','malam'),
  ('2026-12-19','KEVIN','malam'), ('2026-12-20','KEVIN','malam'), ('2026-12-21','KEVIN','malam'), ('2026-12-22','KEVIN','libur'), ('2026-12-23','KEVIN','pagi'), ('2026-12-24','KEVIN','pagi'),
  ('2026-12-25','KEVIN','pagi'), ('2026-12-26','KEVIN','malam'), ('2026-12-27','KEVIN','malam'), ('2026-12-28','KEVIN','malam'), ('2026-12-29','KEVIN','libur'), ('2026-12-30','KEVIN','malam'),
  ('2026-12-31','KEVIN','malam'),
  ('2026-12-01','BRIAN','malam'), ('2026-12-02','BRIAN','malam'), ('2026-12-03','BRIAN','libur'), ('2026-12-04','BRIAN','malam'), ('2026-12-05','BRIAN','malam'), ('2026-12-06','BRIAN','malam'),
  ('2026-12-07','BRIAN','pagi'), ('2026-12-08','BRIAN','pagi'), ('2026-12-09','BRIAN','malam'), ('2026-12-10','BRIAN','libur'), ('2026-12-11','BRIAN','pagi'), ('2026-12-12','BRIAN','malam'),
  ('2026-12-13','BRIAN','pagi'), ('2026-12-14','BRIAN','pagi'), ('2026-12-15','BRIAN','malam'), ('2026-12-16','BRIAN','malam'), ('2026-12-17','BRIAN','libur'), ('2026-12-18','BRIAN','pagi'),
  ('2026-12-19','BRIAN','pagi'), ('2026-12-20','BRIAN','pagi'), ('2026-12-21','BRIAN','malam'), ('2026-12-22','BRIAN','malam'), ('2026-12-23','BRIAN','malam'), ('2026-12-24','BRIAN','libur'),
  ('2026-12-25','BRIAN','malam'), ('2026-12-26','BRIAN','malam'), ('2026-12-27','BRIAN','malam'), ('2026-12-28','BRIAN','pagi'), ('2026-12-29','BRIAN','pagi'), ('2026-12-30','BRIAN','malam'),
  ('2026-12-31','BRIAN','libur'),
  ('2026-12-01','PUTRI','malam'), ('2026-12-02','PUTRI','malam'), ('2026-12-03','PUTRI','libur'), ('2026-12-04','PUTRI','malam'), ('2026-12-05','PUTRI','malam'), ('2026-12-06','PUTRI','malam'),
  ('2026-12-07','PUTRI','malam'), ('2026-12-08','PUTRI','malam'), ('2026-12-09','PUTRI','malam'), ('2026-12-10','PUTRI','libur'), ('2026-12-11','PUTRI','pagi'), ('2026-12-12','PUTRI','pagi'),
  ('2026-12-13','PUTRI','malam'), ('2026-12-14','PUTRI','malam'), ('2026-12-15','PUTRI','malam'), ('2026-12-16','PUTRI','malam'), ('2026-12-17','PUTRI','libur'), ('2026-12-18','PUTRI','malam'),
  ('2026-12-19','PUTRI','malam'), ('2026-12-20','PUTRI','pagi'), ('2026-12-21','PUTRI','pagi'), ('2026-12-22','PUTRI','malam'), ('2026-12-23','PUTRI','malam'), ('2026-12-24','PUTRI','libur'),
  ('2026-12-25','PUTRI','pagi'), ('2026-12-26','PUTRI','pagi'), ('2026-12-27','PUTRI','malam'), ('2026-12-28','PUTRI','malam'), ('2026-12-29','PUTRI','malam'), ('2026-12-30','PUTRI','malam'),
  ('2026-12-31','PUTRI','libur'),
  ('2026-12-01','VIONA','pagi'), ('2026-12-02','VIONA','pagi'), ('2026-12-03','VIONA','malam'), ('2026-12-04','VIONA','malam'), ('2026-12-05','VIONA','pagi'), ('2026-12-06','VIONA','pagi'),
  ('2026-12-07','VIONA','libur'), ('2026-12-08','VIONA','pagi'), ('2026-12-09','VIONA','pagi'), ('2026-12-10','VIONA','malam'), ('2026-12-11','VIONA','malam'), ('2026-12-12','VIONA','malam'),
  ('2026-12-13','VIONA','malam'), ('2026-12-14','VIONA','libur'), ('2026-12-15','VIONA','malam'), ('2026-12-16','VIONA','malam'), ('2026-12-17','VIONA','malam'), ('2026-12-18','VIONA','pagi'),
  ('2026-12-19','VIONA','malam'), ('2026-12-20','VIONA','malam'), ('2026-12-21','VIONA','libur'), ('2026-12-22','VIONA','malam'), ('2026-12-23','VIONA','malam'), ('2026-12-24','VIONA','malam'),
  ('2026-12-25','VIONA','malam'), ('2026-12-26','VIONA','pagi'), ('2026-12-27','VIONA','malam'), ('2026-12-28','VIONA','libur'), ('2026-12-29','VIONA','pagi'), ('2026-12-30','VIONA','pagi'),
  ('2026-12-31','VIONA','malam'),
  ('2026-12-01','RIFKY','malam'), ('2026-12-02','RIFKY','libur'), ('2026-12-03','RIFKY','pagi'), ('2026-12-04','RIFKY','pagi'), ('2026-12-05','RIFKY','pagi'), ('2026-12-06','RIFKY','pagi'),
  ('2026-12-07','RIFKY','pagi'), ('2026-12-08','RIFKY','malam'), ('2026-12-09','RIFKY','libur'), ('2026-12-10','RIFKY','pagi'), ('2026-12-11','RIFKY','malam'), ('2026-12-12','RIFKY','malam'),
  ('2026-12-13','RIFKY','pagi'), ('2026-12-14','RIFKY','pagi'), ('2026-12-15','RIFKY','pagi'), ('2026-12-16','RIFKY','libur'), ('2026-12-17','RIFKY','pagi'), ('2026-12-18','RIFKY','pagi'),
  ('2026-12-19','RIFKY','malam'), ('2026-12-20','RIFKY','malam'), ('2026-12-21','RIFKY','malam'), ('2026-12-22','RIFKY','malam'), ('2026-12-23','RIFKY','libur'), ('2026-12-24','RIFKY','malam'),
  ('2026-12-25','RIFKY','malam'), ('2026-12-26','RIFKY','malam'), ('2026-12-27','RIFKY','pagi'), ('2026-12-28','RIFKY','pagi'), ('2026-12-29','RIFKY','malam'), ('2026-12-30','RIFKY','libur'),
  ('2026-12-31','RIFKY','pagi')
) as v(d, n, s)
left join staff_profiles p on upper(p.nickname) = v.n
on conflict (work_date, name) do nothing;

-- Result: shifts per person in December.
select name, username, count(*) filter (where shift = 'pagi') as pagi, count(*) filter (where shift = 'malam') as malam,
  count(*) filter (where shift = 'libur') as libur
from shift_schedule where work_date between '2026-12-01' and '2026-12-31' group by name, username order by name;
