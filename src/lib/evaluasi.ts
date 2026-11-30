// Monthly evaluation per staff (Zaky, 30 Nov 2026): attendance (on time or late, missed days) next to
// checklist performance, for the owner's staff reviews. Attendance logic lives here; checklist numbers
// come from summarize() in performa.ts.

import type { AttendanceRow } from "./absen";
import { SHIFT_START, type ScheduleRow } from "./jadwal";

/** Clocking in up to this many minutes after the shift starts still counts as on time (Claude's default, not Zaky's). */
export const TELAT_TOLERANSI = 10;
export const SHIFT_END: Record<"pagi" | "malam", string> = { pagi: "15:00", malam: "22:30" };

const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
/** Minutes after midnight WIB on `date` of the instant `iso`. */
const minOf = (date: string, iso: string) => Math.round((Date.parse(iso) - Date.parse(`${date}T00:00:00+07:00`)) / 60000);

/** The shift someone really came for: clocking in before 12.00 is pagi, from 12.00 malam. */
export const actualShift = (date: string, clockIn: string): "pagi" | "malam" => (minOf(date, clockIn) < 12 * 60 ? "pagi" : "malam");

export type Late = { date: string; shift: string; minutes: number };

export type Presensi = {
  username: string;
  /** Days the schedule had them on pagi or malam (past days only, closed days left out). */
  scheduled: number;
  /** Days they clocked in at all. */
  present: number;
  /** Scheduled days with no clock in. */
  absent: string[];
  /** Clock ins more than TELAT_TOLERANSI minutes after the shift start. */
  late: Late[];
  lateMinutes: number;
  /** Clock outs more than TELAT_TOLERANSI minutes before the shift end. */
  early: Late[];
  forgotOut: string[];
  otherShift: string[];
  onDayOff: string[];
  /** Finished clock ins, in minutes. */
  worked: number;
};

/**
 * Attendance per person between `from` and `to`. Days before `today` with no clock in from anyone are taken
 * as closed (19 Nov 2026 had no sales) and nobody is counted absent then; today is only judged by clock ins.
 */
export function presensi(sched: ScheduleRow[], att: AttendanceRow[], from: string, to: string, today: string) {
  const inRange = (d: string) => d >= from && d <= to;
  const openDays = new Set(att.filter((a) => inRange(a.work_date)).map((a) => a.work_date));
  const people = new Map<string, Presensi>();
  const get = (u: string) => {
    let p = people.get(u);
    if (!p) people.set(u, (p = { username: u, scheduled: 0, present: 0, absent: [], late: [], lateMinutes: 0, early: [], forgotOut: [], otherShift: [], onDayOff: [], worked: 0 }));
    return p;
  };
  const plan = new Map<string, string>();
  for (const s of sched) if (s.username && inRange(s.work_date)) plan.set(`${s.username}|${s.work_date}`, s.shift);

  const byDay = new Map<string, AttendanceRow[]>();
  for (const a of att) {
    if (!inRange(a.work_date)) continue;
    const k = `${a.username}|${a.work_date}`;
    byDay.set(k, [...(byDay.get(k) ?? []), a]);
  }

  for (const [k, shift] of plan) {
    const [u, date] = k.split("|");
    const p = get(u);
    if (shift === "libur") { if (byDay.has(k)) p.onDayOff.push(date); continue; }
    if (date > today || (date < today && !openDays.has(date))) continue;
    if (date === today && !byDay.has(k)) continue;
    p.scheduled++;
    if (!byDay.has(k)) p.absent.push(date);
    else if (!byDay.get(k)!.some((a) => a.shift === shift)) p.otherShift.push(date);
  }

  for (const [k, rows] of byDay) {
    const [u, date] = k.split("|");
    const p = get(u);
    p.present++;
    const first = [...rows].sort((a, b) => a.clock_in.localeCompare(b.clock_in))[0];
    // Judge by the clock-in time, not the shift picked: staff sometimes pick pagi when coming at 14.30.
    const shift = actualShift(date, first.clock_in);
    const lateBy = minOf(date, first.clock_in) - toMin(SHIFT_START[shift]);
    if (lateBy > TELAT_TOLERANSI) { p.late.push({ date, shift, minutes: lateBy }); p.lateMinutes += lateBy; }
    for (const a of rows) {
      if (!a.clock_out) { if (date < today) p.forgotOut.push(date); continue; }
      p.worked += Math.max(0, Math.round((Date.parse(a.clock_out) - Date.parse(a.clock_in)) / 60000));
      const s = actualShift(date, a.clock_in);
      const earlyBy = toMin(SHIFT_END[s]) - minOf(date, a.clock_out);
      if (earlyBy > TELAT_TOLERANSI) p.early.push({ date, shift: s, minutes: earlyBy });
    }
  }
  for (const p of people.values()) for (const l of [p.absent, p.forgotOut, p.otherShift, p.onDayOff]) l.sort();
  for (const p of people.values()) { p.late.sort((a, b) => a.date.localeCompare(b.date)); p.early.sort((a, b) => a.date.localeCompare(b.date)); }
  const closed = datesUpTo(from, to < today ? to : today).filter((d) => d < today && !openDays.has(d));
  return { people, closed };
}

function datesUpTo(from: string, to: string) {
  const out: string[] = [];
  for (let d = new Date(from + "T00:00:00Z"); d.toISOString().slice(0, 10) <= to; d.setUTCDate(d.getUTCDate() + 1)) out.push(d.toISOString().slice(0, 10));
  return out;
}
