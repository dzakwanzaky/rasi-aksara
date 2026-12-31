// Monthly evaluation per staff (Zaky, 30 Nov 2026): attendance (on time or late, missed days) next to
// checklist performance, for the owner's staff reviews. Attendance logic lives here; checklist numbers
// come from summarize() in performa.ts.

import type { AttendanceRow } from "./absen";
import { SHIFT_START, type ScheduleRow } from "./jadwal";

/** Clocking in up to this many minutes after the shift starts still counts as on time (Claude's default, not Zaky's). */
export const TELAT_TOLERANSI = 10;
// SOP presensi (Zaky, 31 Des 2026), berlaku mulai 2 Jan 2027 (Zaky picked the date). Days before that are not
// judged by these rules.
export const SOP_MULAI = "2027-01-02";
/** Late by more than this many minutes is a "telat berat"; SP1_TELAT_BERAT of them in a month = SP 1. */
export const TELAT_BERAT = 30;
export const SP1_TELAT_BERAT = 5;
/** More than this many lates (over TELAT_TOLERANSI) in a month = no bonus that month. */
export const BONUS_MAKS_TELAT = 3;
/** A scheduled day without a clock in, or with a clock in but no clock out, is alpha. An admin filling in the
 * clock out (Rekap > Ubah) takes it off. */
export const ALPHA_TANPA_CLOCK_OUT = true;

export const SHIFT_END: Record<"pagi" | "malam", string> = { pagi: "15:00", malam: "22:30" };

const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
/** Minutes after midnight WIB on `date` of the instant `iso`. */
const minOf = (date: string, iso: string) => Math.round((Date.parse(iso) - Date.parse(`${date}T00:00:00+07:00`)) / 60000);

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
  /** From SOP_MULAI on: scheduled work days with no clock in (or no clock out). */
  alpha: string[];
  /** From SOP_MULAI on: lates of more than TELAT_BERAT minutes. */
  lateHeavy: Late[];
  /** From SOP_MULAI on: lates of more than TELAT_TOLERANSI minutes (what the bonus rule counts). */
  lateSop: Late[];
};

export type Sanksi = { sp1: boolean; bonusOk: boolean; reasons: string[] };

/** What the SOP says for one person's month. */
export function sanksi(p: Presensi): Sanksi {
  const reasons: string[] = [];
  if (p.lateSop.length > BONUS_MAKS_TELAT) reasons.push(`telat >${TELAT_TOLERANSI} menit ${p.lateSop.length}× (maks ${BONUS_MAKS_TELAT})`);
  if (p.alpha.length) reasons.push(`alpha ${p.alpha.length}×`);
  return { sp1: p.lateHeavy.length >= SP1_TELAT_BERAT, bonusOk: reasons.length === 0, reasons };
}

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
    if (!p) people.set(u, (p = { username: u, scheduled: 0, present: 0, absent: [], late: [], lateMinutes: 0, early: [], forgotOut: [], otherShift: [], onDayOff: [], worked: 0, alpha: [], lateHeavy: [], lateSop: [] }));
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
    if (!byDay.has(k)) { p.absent.push(date); if (date >= SOP_MULAI) p.alpha.push(date); }
    else if (ALPHA_TANPA_CLOCK_OUT && date >= SOP_MULAI && date < today && byDay.get(k)!.every((a) => !a.clock_out)) p.alpha.push(date);
    else if (!byDay.get(k)!.some((a) => a.shift === shift)) p.otherShift.push(date);
  }

  for (const [k, rows] of byDay) {
    const [u, date] = k.split("|");
    const p = get(u);
    p.present++;
    const first = [...rows].sort((a, b) => a.clock_in.localeCompare(b.clock_in))[0];
    const shift = (first.shift === "malam" ? "malam" : "pagi") as "pagi" | "malam";
    const lateBy = minOf(date, first.clock_in) - toMin(SHIFT_START[shift]);
    if (lateBy > TELAT_TOLERANSI) {
      p.late.push({ date, shift, minutes: lateBy }); p.lateMinutes += lateBy;
      if (date >= SOP_MULAI) p.lateSop.push({ date, shift, minutes: lateBy });
      if (date >= SOP_MULAI && lateBy > TELAT_BERAT) p.lateHeavy.push({ date, shift, minutes: lateBy });
    }
    for (const a of rows) {
      if (!a.clock_out) { if (date < today) p.forgotOut.push(date); continue; }
      p.worked += Math.max(0, Math.round((Date.parse(a.clock_out) - Date.parse(a.clock_in)) / 60000));
      const s = (a.shift === "malam" ? "malam" : "pagi") as "pagi" | "malam";
      const earlyBy = toMin(SHIFT_END[s]) - minOf(date, a.clock_out);
      if (earlyBy > TELAT_TOLERANSI) p.early.push({ date, shift: s, minutes: earlyBy });
    }
  }
  for (const p of people.values()) for (const l of [p.absent, p.forgotOut, p.otherShift, p.onDayOff, p.alpha]) l.sort();
  for (const p of people.values()) { p.late.sort((a, b) => a.date.localeCompare(b.date)); p.early.sort((a, b) => a.date.localeCompare(b.date)); for (const l of [p.lateHeavy, p.lateSop]) l.sort((a, b) => a.date.localeCompare(b.date)); }
  const closed = datesUpTo(from, to < today ? to : today).filter((d) => d < today && !openDays.has(d));
  return { people, closed };
}

function datesUpTo(from: string, to: string) {
  const out: string[] = [];
  for (let d = new Date(from + "T00:00:00Z"); d.toISOString().slice(0, 10) <= to; d.setUTCDate(d.getUTCDate() + 1)) out.push(d.toISOString().slice(0, 10));
  return out;
}
