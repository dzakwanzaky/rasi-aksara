import { describe, expect, it } from "vitest";
import { HOURS, SHEETS, hoursFor, readAmount, sheetForTime, tickKeys } from "./checklist";

describe("readAmount", () => {
  it("reads rupiah with thousand dots", () => {
    expect(readAmount("Rp 1.250.000")).toBe(1250000);
    expect(readAmount("1250000")).toBe(1250000);
  });
  it("reads decimals with a comma or a lone dot", () => {
    expect(readAmount("45,2")).toBe(45.2);
    expect(readAmount("45.2")).toBe(45.2);
  });
  it("is null when empty or unreadable", () => {
    expect(readAmount("")).toBeNull();
    expect(readAmount("abc")).toBeNull();
    expect(readAmount(null)).toBeNull();
  });
});

describe("sheetForTime", () => {
  it("picks the checklist for the time of day", () => {
    expect(sheetForTime(7, 10)).toBe("opening");
    expect(sheetForTime(10, 0)).toBe("operasional");
    expect(sheetForTime(14, 10)).toBe("handover");
    expect(sheetForTime(19, 0)).toBe("operasional");
    expect(sheetForTime(21, 40)).toBe("closing");
  });
});

describe("checklist keys", () => {
  it("are unique across all sheets", () => {
    const keys = SHEETS.flatMap((s) => tickKeys(s));
    expect(new Set(keys).size).toBe(keys.length);
  });
  it("count hourly rounds only up to the current hour", () => {
    const op = SHEETS.find((s) => s.id === "operasional")!;
    expect(tickKeys(op, 10)).toHaveLength(1 * 6);
    expect(tickKeys(op, 16)).toHaveLength(3 * 6);
    expect(tickKeys(op)).toHaveLength(HOURS.length * 6);
  });
  it("use 5 rounds at quiet hours from 14 Nov 2026, every hour before", () => {
    const op = SHEETS.find((s) => s.id === "operasional")!;
    expect(hoursFor("2026-11-14")).toEqual([10, 12, 14, 17, 20]);
    expect(hoursFor("2026-11-13")).toHaveLength(13);
    expect(tickKeys(op, 24, "2026-11-13")).toHaveLength(13 * 6);
    expect(tickKeys(op, 24, "2026-11-14")).toHaveLength(5 * 6);
  });
  it("drop the items Zaky crossed out from 23 Nov 2026, older days keep them", () => {
    const sheet = (id: string) => SHEETS.find((s) => s.id === id)!;
    const gone = ["handover:lapor-bersih", "handover:pending", "handover:owner", "handover:kas", "closing:meja-kosong",
      "closing:hitung", "closing:beli", "closing:lapor-wa", "closing:tutup-majoo", "closing:cash", "closing:modal", "closing:selisih-kas"];
    const before = [...tickKeys(sheet("handover"), 24, "2026-11-22"), ...tickKeys(sheet("closing"), 24, "2026-11-22")];
    const after = [...tickKeys(sheet("handover"), 24, "2026-11-23"), ...tickKeys(sheet("closing"), 24, "2026-11-23")];
    for (const k of gone) {
      expect(before).toContain(k);
      expect(after).not.toContain(k);
    }
    expect(after).toContain("closing:cash-box");
    expect(after).toContain("handover:token");
  });
});

describe("prepare check", () => {
  it("is on the Ganti shift sheet from 11 Des 2026 and counts for the evening shift", () => {
    const handover = SHEETS.find((s) => s.id === "handover")!;
    expect(tickKeys(handover, 24, "2026-12-10")).not.toContain("handover:cek-bar");
    expect(tickKeys(handover, 24, "2026-12-11")).toEqual(expect.arrayContaining(["handover:cek-bar", "handover:cek-kitchen"]));
  });
  it("adds the morning check of last night's prepare to Opening from 12 Des 2026", () => {
    const opening = SHEETS.find((s) => s.id === "opening")!;
    expect(tickKeys(opening, 24, "2026-12-11")).not.toContain("opening:cek-bar");
    expect(tickKeys(opening, 24, "2026-12-12")).toEqual(expect.arrayContaining(["opening:cek-bar", "opening:cek-kitchen"]));
  });
});
