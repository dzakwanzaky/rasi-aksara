import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/admin";
import { clock, minutesWorked, shiftLabel, type AttendanceRow } from "@/lib/absen";
import { SHIFT_START, dayShort, jadwalInfo, type ScheduleRow } from "@/lib/jadwal";
import { SOP_MULAI } from "@/lib/evaluasi";
import { todayJakarta } from "@/lib/data";
import { fullName, scheduleName, shortName } from "@/lib/names";
import { loadNames } from "@/lib/names-server";

// Jadwal vs absen for one month (?bulan=2026-11), one row per staff per day, for payroll (Zaky, 30 Nov 2026).
// Opens in Excel / Google Sheets. Admin only.
export async function GET(req: Request) {
  const bulan = new URL(req.url).searchParams.get("bulan") ?? "";
  if (!/^\d{4}-\d{2}$/.test(bulan)) return new Response("bulan=YYYY-MM", { status: 400 });
  const supabase = await createClient();
  if (!(await isAdmin(supabase))) return new Response("Khusus admin", { status: 403 });

  const [y, m] = bulan.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  const from = `${bulan}-01`, to = `${next}-01`;
  const cols = "id, username, work_date, shift, clock_in, clock_out, in_dist_m, out_dist_m, koreksi";
  const [{ data: att, error }, { data: sched }] = await Promise.all([
    supabase.from("attendance").select(cols).gte("work_date", from).lt("work_date", to).order("clock_in").limit(5000),
    supabase.from("shift_schedule").select("work_date, name, username, shift").gte("work_date", from).lt("work_date", to).limit(5000),
  ]);
  if (error) return new Response(error.message, { status: 500 });
  const book = await loadNames(supabase);

  // Key each person by login; a schedule name not yet linked to a login keys by its own name.
  type Line = { date: string; key: string; name: string; full: string; username: string; jadwal: string; abs: AttendanceRow[] };
  const lines = new Map<string, Line>();
  const line = (date: string, key: string, name: string, full: string, username: string) => {
    const id = `${key}|${date}`;
    let l = lines.get(id);
    if (!l) lines.set(id, (l = { date, key, name, full, username, jadwal: "", abs: [] }));
    return l;
  };
  for (const s of (sched ?? []) as ScheduleRow[]) {
    const key = s.username ?? `#${s.name}`;
    const l = line(s.work_date, key, scheduleName(book, s), s.username ? fullName(book, s.username) : scheduleName(book, s), s.username ?? "");
    l.jadwal = s.shift;
  }
  for (const a of (att ?? []) as AttendanceRow[]) {
    line(a.work_date, a.username, shortName(book, a.username), fullName(book, a.username), a.username).abs.push(a);
  }

  const cell = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows: unknown[][] = [[
    "TANGGAL", "HARI", "NAMA LENGKAP", "PANGGILAN", "USERNAME", "JADWAL", "SHIFT ABSEN", "MASUK", "KELUAR",
    "DURASI (JAM)", "TELAT (MENIT)", "STATUS", "KOREKSI ADMIN",
  ]];
  const sorted = [...lines.values()].sort((a, b) => a.full.localeCompare(b.full) || a.date.localeCompare(b.date));
  for (const l of sorted) {
    const jadwal = jadwalInfo(l.jadwal)?.label ?? "";
    if (!l.abs.length) {
      const status = l.jadwal === "libur" ? "Libur" : !l.jadwal ? "" : l.date >= SOP_MULAI ? "Alpha (tidak clock in)" : "Tidak absen";
      rows.push([l.date, dayShort(l.date), l.full, l.name, l.username, jadwal, "", "", "", "", "", status, ""]);
      continue;
    }
    for (const a of l.abs) {
      const min = minutesWorked(a);
      const startIso = new Date(`${a.work_date}T${SHIFT_START[a.shift as "pagi" | "malam"] ?? "00:00"}:00+07:00`).getTime();
      const late = Math.round((Date.parse(a.clock_in) - startIso) / 60000);
      const status = !a.clock_out ? (l.date >= SOP_MULAI && l.date < todayJakarta() && l.jadwal !== "libur" ? "Alpha (tidak clock out)" : "Lupa clock out")
        : l.jadwal === "libur" ? "Masuk di hari libur"
        : l.jadwal && l.jadwal !== a.shift ? "Masuk shift lain"
        : !l.jadwal ? "Masuk (tanpa jadwal)" : "Hadir";
      rows.push([
        l.date, dayShort(l.date), l.full, l.name, l.username, jadwal, shiftLabel(a.shift),
        clock(a.clock_in), clock(a.clock_out), min == null ? "" : (min / 60).toFixed(2).replace(".", ","),
        late > 0 ? late : "", status, a.koreksi ?? "",
      ]);
    }
  }
  const csv = "﻿" + rows.map((r) => r.map(cell).join(",")).join("\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="rekap-absen-${bulan}.csv"`,
    },
  });
}
