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

  it("judges lateness by the clock-in time when the wrong shift was picked", () => {
    const { people } = presensi([plan("rafi", "2026-11-20", "pagi")], [att("rafi", "2026-11-20", "pagi", "14.29".replace(".", ":"), "22:30")], "2026-11-01", "2026-11-30", "2026-11-21");
    expect(people.get("rafi")!.late).toEqual([]);
  });
});
