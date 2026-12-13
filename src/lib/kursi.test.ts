import { describe, expect, it } from "vitest";
import { agoText, isStale, overlaps, parseSeatMap, tableState, totals, type SeatTable } from "./kursi";

const t = (p: Partial<SeatTable>): SeatTable => ({
  id: 1, zone_id: 1, label: "Meja", shape: "kotak", seats: 4, x: 1, y: 1, w: 1, h: 1, occupied: 0, ...p,
});

describe("kursi", () => {
  it("tableState", () => {
    expect(tableState(t({ occupied: 0 }))).toBe("kosong");
    expect(tableState(t({ occupied: 2 }))).toBe("sebagian");
    expect(tableState(t({ occupied: 4 }))).toBe("penuh");
    expect(tableState(t({ shape: "penanda", seats: 0 }))).toBe("penanda");
  });

  it("totals skip markers", () => {
    const s = totals([t({ id: 1, occupied: 4 }), t({ id: 2, seats: 2 }), t({ id: 3, shape: "penanda", seats: 0 })]);
    expect(s).toEqual({ seats: 6, occupied: 4, free: 2, freeTables: 1, tables: 2 });
  });

  it("agoText and stale", () => {
    const now = new Date("2026-12-13T10:00:00Z");
    expect(agoText("2026-12-13T09:59:40Z", now)).toBe("baru saja");
    expect(agoText("2026-12-13T09:45:00Z", now)).toBe("15 menit lalu");
    expect(agoText("2026-12-13T07:00:00Z", now)).toBe("3 jam lalu");
    expect(isStale("2026-12-13T09:00:00Z", now)).toBe(false);
    expect(isStale("2026-12-13T07:00:00Z", now)).toBe(true);
    expect(isStale(null, now)).toBe(true);
  });

  it("overlaps only within a zone", () => {
    const a = t({ id: 1, x: 1, w: 2 }), b = t({ id: 2, x: 2 }), c = t({ id: 3, x: 2, zone_id: 2 }), d = t({ id: 4, x: 3 });
    expect([...overlaps([a, b, c, d])].sort()).toEqual([1, 2]);
  });

  it("parseSeatMap tolerates junk", () => {
    const m = parseSeatMap({ open: false, zones: [{ id: "1", name: "Indoor" }], tables: [{ id: 2, shape: "x" }] });
    expect(m.open).toBe(false);
    expect(m.zones[0]).toEqual({ id: 1, name: "Indoor", cols: 6, rows: 4 });
    expect(m.tables[0].shape).toBe("kotak");
    expect(parseSeatMap(null).tables).toEqual([]);
  });
});
