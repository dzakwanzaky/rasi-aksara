import { describe, expect, it } from "vitest";
import { HOURLY_HOURS as HOURS, SHEETS, hourlyKey, tickKeys } from "./checklist";
import { isMorningPrep, itemInfo, minutesInto, periodRange, summarize, type Row } from "./performa";

const at = (date: string, time: string) => new Date(`${date}T${time}:00+07:00`).toISOString();
const tick = (date: string, key: string, by: string, time: string): Row =>
  ({ check_date: date, key, done: true, done_by: by, done_at: at(date, time) });
const ROUND = ["lantai-in", "lantai-out", "mushola", "tissue", "parkir", "sampah"];
const round = (date: string, hour: number, by: string, time: string) => ROUND.map((i) => tick(date, hourlyKey(hour, i), by, time));

describe("periodRange", () => {
  it("covers a day, a Monday–Sunday week and a calendar month", () => {
    expect(periodRange("hari", "2026-10-18")).toEqual({ from: "2026-10-18", to: "2026-10-18", prev: "2026-10-17", next: "2026-10-19" });
    // 18 Oct 2026 is a Sunday.
    expect(periodRange("minggu", "2026-10-18")).toMatchObject({ from: "2026-10-12", to: "2026-10-18", prev: "2026-10-05", next: "2026-10-19" });
    expect(periodRange("bulan", "2026-10-18")).toMatchObject({ from: "2026-10-01", to: "2026-10-31", prev: "2026-09-01", next: "2026-11-01" });
    expect(periodRange("bulan", "2026-12-05")).toMatchObject({ to: "2026-12-31", next: "2027-01-01" });
  });
});

describe("itemInfo", () => {
  it("gives a due time 30 minutes after the printed time, the hour's end for hourly, the shift's end otherwise", () => {
    expect(itemInfo("opening:pintu")?.due).toBe(7 * 60 + 35);
    expect(itemInfo(hourlyKey(10, "parkir"))?.due).toBe(11 * 60);
    expect(itemInfo("handover:kas")?.due).toBe(14 * 60 + 30);
    expect(itemInfo("closing:catatan")).toBeUndefined();
  });
  it("reads tick times in WIB", () => {
    expect(minutesInto("2026-10-18", at("2026-10-18", "07:05"))).toBe(425);
  });
});

describe("summarize", () => {
  const day = "2026-10-17";
  const opts = { from: day, to: day, today: "2026-10-18", hourNow: 12 };

  it("counts ticks and late ticks per staff", () => {
    const s = summarize([tick(day, "opening:pintu", "rifky", "07:10"), tick(day, "opening:tanaman", "rifky", "07:50")], opts);
    expect(s.staff).toMatchObject([{ name: "rifky", ticks: 2, late: 1 }]);
    expect(s.ticks).toBe(2);
  });

  it("blames a missed round on whoever was on that shift", () => {
    const rows = [
      tick(day, "opening:pintu", "rifky", "07:05"),          // morning shift
      ...HOURS.filter((h) => h !== 10 && h < 14).flatMap((h) => round(day, h, "rifky", `${String(h).padStart(2, "0")}:15`)),
      tick(day, "handover:tanaman", "dina", "14:05"),        // evening shift
      ...HOURS.filter((h) => h >= 14 && h !== 20).flatMap((h) => round(day, h, "dina", `${h}:20`)),
      ...round(day, 20, "dina", "20:30").slice(0, 3),         // half a round
      tick(day, "closing:lampu", "dina", "22:20"),
    ];
    const s = summarize(rows, opts);
    expect(s.missed.map((r) => [r.hour, r.onDuty])).toEqual([[10, ["rifky"]]]);
    expect(s.partial.map((r) => [r.hour, r.onDuty])).toEqual([[20, ["dina"]]]);
    const rifky = s.staff.find((x) => x.name === "rifky")!;
    const dina = s.staff.find((x) => x.name === "dina")!;
    expect([rifky.missed, rifky.partial, rifky.rounds]).toEqual([1, 0, 4]);
    expect([dina.missed, dina.partial, dina.rounds]).toEqual([0, 1, 8]);
    expect(s.roundsJudged).toBe(13);
    expect(s.roundsFull).toBe(11);
  });

  it("only judges today's rounds whose hour is over, and skips days nobody used", () => {
    const today = "2026-10-18";
    const s = summarize([tick(today, "opening:pintu", "rifky", "07:05")], { from: "2026-10-16", to: today, today, hourNow: 12 });
    expect(s.activeDays).toEqual([today]);
    expect(s.missed.map((r) => r.hour)).toEqual([9, 10, 11]);
    expect(s.skipped).toBe(0);
  });

  it("shows who leaves the shared checklist to their shift mates", () => {
    const rows = [
      ...["pintu", "tanaman", "pel-indoor", "pel-teras", "mushola", "kamar-mandi"].map((i) => tick(day, `opening:${i}`, "rifky", "07:10")),
      ...["rak-buku", "meja-kursi"].map((i) => tick(day, `opening:${i}`, "budi", "07:20")),
      tick(day, "closing:lampu", "dina", "22:20"),
    ];
    const s = summarize(rows, opts);
    const budi = s.staff.find((x) => x.name === "budi")!;
    // Points, not ticks: Rifky's six included four heavy cleaning jobs (3 points each).
    expect(budi.share).toEqual({ own: 4, total: 18, fair: 9, peers: ["rifky"] });
    expect(budi.points).toBe(4);
    expect(s.staff.find((x) => x.name === "dina")!.share).toEqual({ own: 1, total: 1, fair: 1, peers: [] });
  });

  it("passes a shift only when its whole checklist and every hourly round is ticked", () => {
    const opening = SHEETS.find((x) => x.id === "opening")!;
    const all = tickKeys(opening).map((k) => tick(day, k, "rifky", "07:20"));
    const rounds = HOURS.filter((h) => h < 14).flatMap((h) => round(day, h, "rifky", `${String(h).padStart(2, "0")}:10`));
    const full = summarize([...all, ...rounds], opts);
    expect(full.shifts).toEqual([expect.objectContaining({ morning: true, passed: true, missedRounds: [], open: [], people: ["rifky"] })]);
    expect(full.staff[0]).toMatchObject({ shiftsJudged: 1, shiftsPassed: 1 });

    const short = summarize([...all.slice(1), ...rounds.slice(6)], opts);
    expect(short.shifts[0]).toMatchObject({ passed: false, missedRounds: [9], open: ["Opening · Buka pintu dan ventilasi ruangan"] });
    expect(short.staff[0]).toMatchObject({ shiftsJudged: 1, shiftsPassed: 0 });

    // Today's morning shift isn't judged until it's over.
    const today = summarize([...all, ...rounds].map((r) => ({ ...r, check_date: "2026-10-18", done_at: r.done_at!.replace("2026-10-17", "2026-10-18") })),
      { from: "2026-10-18", to: "2026-10-18", today: "2026-10-18", hourNow: 12 });
    expect(today.shifts[0].passed).toBeNull();
  });

  it("gives each person a target of 80% of an even split of the shift's points", () => {
    const opening = SHEETS.find((x) => x.id === "opening")!;
    const keys = tickKeys(opening);
    // Rifky does the whole opening (48 points) and the rounds; Budi ticks two things.
    const rows = [
      ...keys.slice(2).map((k) => tick(day, k, "rifky", "07:20")),
      ...keys.slice(0, 2).map((k) => tick(day, k, "budi", "07:10")),
      ...HOURS.filter((h) => h < 14).flatMap((h) => round(day, h, "rifky", `${String(h).padStart(2, "0")}:10`)),
    ];
    const s = summarize(rows, opts);
    const shift = s.shifts[0];
    expect(shift.possible).toBe(93);
    expect(shift.passed).toBe(true);
    // 93 / 2 people = 46.5, 80% of that = 37.
    expect(shift.own).toEqual([
      { name: "rifky", points: 91, target: 37, passed: true },
      { name: "budi", points: 2, target: 37, passed: false },
    ]);
    expect(s.staff.find((x) => x.name === "budi")).toMatchObject({ shiftsPassed: 1, ownPassed: 0 });
  });

  it("judges only the 5 quiet-hour rounds from 14 Nov 2026", () => {
    const d = "2026-11-14";
    const opening = SHEETS.find((x) => x.id === "opening")!;
    const all = tickKeys(opening).map((k) => tick(d, k, "rifky", "07:20"));
    const rounds = [10, 12].flatMap((h) => round(d, h, "rifky", `${h}:10`));
    // Shift 1 prepares bar and kitchen for shift 2 before handover; that counts for the morning shift.
    const handover = SHEETS.find((x) => x.id === "handover")!;
    const prep = tickKeys(handover, 24, d).filter(isMorningPrep).map((k) => tick(d, k, "rifky", "13:30"));
    expect(prep).toHaveLength(12);
    const s = summarize([...all, ...rounds, ...prep], { from: d, to: d, today: "2026-11-20", hourNow: 0 });
    expect(s.shifts[0]).toMatchObject({ morning: true, passed: true, missedRounds: [] });
    expect(s.shifts[0].possible).toBe(48 + 23 + 2 * 9);
    // Before 14 Nov the prep items aren't on the list, so older shifts aren't judged on them.
    expect(tickKeys(handover, 24, "2026-11-13").filter(isMorningPrep)).toHaveLength(0);
    expect(s.roundsJudged).toBe(5);
    expect(s.missed.map((r) => r.hour)).toEqual([14, 17, 20]);
  });
});

describe("prepare double check (from 11 Des 2026)", () => {
  const d = "2026-12-12";
  const opts = { from: d, to: d, today: "2026-12-20", hourNow: 12 };
  const cek = (date: string, key: string, by: string, time: string, value: string): Row => ({ ...tick(date, key, by, time), value });

  it("cancels points of prepare the next shift rejected, and counts it as not done", () => {
    const rows = [
      tick(d, "handover:prep-susu", "rifky", "13:40"),
      tick(d, "handover:prep-sirup", "rifky", "13:45"),
      cek(d, "handover:cek-bar", "putri", "14:20", "prep-susu:kurang"),
      tick(d, "closing:prep-espresso", "putri", "21:00"),
      // Next morning's opening judges tonight's closing prepare.
      cek("2026-12-13", "opening:cek-bar", "kafin", "07:20", "prep-espresso:kosong"),
    ];
    const s = summarize(rows, opts);
    const rifky = s.staff.find((x) => x.name === "rifky")!;
    expect(rifky.ticks).toBe(1);
    expect(rifky.rejected).toMatchObject([{ key: "handover:prep-susu", why: "Jumlah kurang", checkedBy: "putri" }]);
    expect(s.staff.find((x) => x.name === "putri")!.rejected).toMatchObject([{ key: "closing:prep-espresso", why: "Tidak dibuat", checkedBy: "kafin" }]);
    expect(s.rejected).toHaveLength(2);
    const morning = s.shifts.find((x) => x.morning)!;
    expect(morning.open.some((l) => l.includes("ditolak: Jumlah kurang"))).toBe(true);
  });

  it("ignores problems marked on a check nobody ticked", () => {
    const rows = [tick(d, "handover:prep-susu", "rifky", "13:40"), { ...cek(d, "handover:cek-bar", "putri", "14:20", "prep-susu:kurang"), done: false }];
    expect(summarize(rows, opts).rejected).toHaveLength(0);
  });
});
