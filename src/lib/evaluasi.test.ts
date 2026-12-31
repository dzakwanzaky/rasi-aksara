import { describe, expect, it } from "vitest";
import { presensi } from "./evaluasi";
import type { AttendanceRow } from "./absen";
import type { ScheduleRow } from "./jadwal";

let id = 0;
const att = (username: string, work_date: string, shift: string, inHHMM: string, outHHMM: string | null): AttendanceRow => ({
  id: ++id, username, work_date, shift,
  clock_in: new Date(`${work_date}T${inHHMM}:00+07:00`).toISOString(),
  clock_out: outHHMM ? new Date(`${work_date}T${outHHMM}:00+07:00`).toISOString() : null,
  in_dist_m: 1, out_dist_m: 1, koreksi: null,
});
const plan = (username: string, work_date: string, shift: ScheduleRow["shift"]): ScheduleRow => ({ work_date, name: username.toUpperCase(), username, shift });

describe("presensi", () => {
  it("counts late, early, absent and forgotten clock outs, skipping closed days", () => {
    const sched = [
      plan("kevin", "2026-11-01", "pagi"), plan("kevin", "2026-11-02", "malam"), plan("kevin", "2026-11-03", "pagi"),
      plan("kevin", "2026-11-04", "libur"), plan("kevin", "2026-11-05", "pagi"), plan("putri", "2026-11-05", "malam"),
    ];
    const rows = [
      att("kevin", "2026-11-01", "pagi", "07:08", "15:00"),   // within tolerance
      att("kevin", "2026-11-02", "malam", "14:55", "21:00"),  // 25 min late, left 90 min early
      // 3 Nov: nobody clocked in -> closed, not absent
      att("kevin", "2026-11-04", "pagi", "07:00", null),      // came on a day off, forgot clock out
      att("putri", "2026-11-05", "malam", "14:30", "22:30"),  // kevin absent on 5 Nov
    ];
    const { people, closed } = presensi(sched, rows, "2026-11-01", "2026-11-30", "2026-11-06");
    const k = people.get("kevin")!;
    expect(closed).toEqual(["2026-11-03"]);
    expect(k.scheduled).toBe(3);
    expect(k.present).toBe(3);
    expect(k.absent).toEqual(["2026-11-05"]);
    expect(k.late).toEqual([{ date: "2026-11-02", shift: "malam", minutes: 25 }]);
    expect(k.lateMinutes).toBe(25);
    expect(k.early).toEqual([{ date: "2026-11-02", shift: "malam", minutes: 90 }]);
    expect(k.forgotOut).toEqual(["2026-11-04"]);
    expect(k.onDayOff).toEqual(["2026-11-04"]);
    expect(k.worked).toBe(472 + 365);
    expect(people.get("putri")!.late).toEqual([]);
  });
});

describe("SOP presensi (from 2 Jan 2027)", () => {
  it("counts alpha for no clock in and no clock out, SP 1 at 5 lates over 30 min, no bonus over 3 lates", async () => {
    const { sanksi } = await import("./evaluasi");
    const days = Array.from({ length: 9 }, (_, i) => `2027-01-${String(i + 2).padStart(2, "0")}`);
    const sched = days.map((d) => plan("kevin", d, "pagi"));
    const rows = [
      ...days.slice(0, 5).map((d) => att("kevin", d, "pagi", "07:35", "15:00")), // 5 x 35 min late
      att("kevin", days[5], "pagi", "07:00", null), // no clock out -> alpha
      // days[6]: no clock in -> alpha (putri was there, so the cafe was open)
      att("putri", days[6], "malam", "14:30", "22:30"),
      att("kevin", days[7], "pagi", "07:15", "15:00"), // late 15 min, not heavy
      att("kevin", days[8], "pagi", "07:00", null), // today, still working: not alpha yet
    ];
    const { people } = presensi(sched, rows, "2027-01-01", "2027-01-31", days[8]);
    const k = people.get("kevin")!;
    expect(k.alpha).toEqual([days[5], days[6]]);
    expect(k.lateHeavy.length).toBe(5);
    expect(k.lateSop.length).toBe(6);
    const s = sanksi(k);
    expect(s.sp1).toBe(true);
    expect(s.bonusOk).toBe(false);
  });

  it("does not judge days before the SOP start", () => {
    const { people } = presensi([plan("kevin", "2026-12-30", "pagi")], [att("putri", "2026-12-30", "pagi", "07:00", "15:00")], "2026-12-01", "2026-12-31", "2027-01-01");
    expect(people.get("kevin")!.alpha).toEqual([]);
    expect(people.get("kevin")!.absent).toEqual(["2026-12-30"]);
  });
});
