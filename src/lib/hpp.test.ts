import { describe, expect, it } from "vitest";
import { Hpp, perUnit, readNum, sortResep, type Bahan, type Resep, type ResepLine } from "./hpp";

const b = (id: number, name: string, unit: string, isi: number, harga: number): Bahan => ({ id, name, unit, isi, harga, kemasan: null, catatan: null });
const r = (id: number, name: string, o: Partial<Resep> = {}): Resep =>
  ({ id, name, kategori: "Signature", harga_jual: null, hasil: 1, satuan_hasil: "porsi", setengah_jadi: false, catatan: null, aktif: true, urutan: 0, ...o });
let n = 0;
const l = (resep_id: number, x: { bahan?: number; sub?: number }, qty: number): ResepLine =>
  ({ id: ++n, resep_id, bahan_id: x.bahan ?? null, sub_id: x.sub ?? null, qty, catatan: null });

// Rasi Nara with the 13 Des takaran and latest prices (creamer Rp43.000 / 500 gr).
const BAHAN = [
  b(1, "Fresh Milk", "ml", 12000, 255000),
  b(2, "Creamer", "gr", 500, 43000),
  b(3, "Air Galon", "ml", 19000, 20000),
  b(4, "Kental Manis", "ml", 2500, 60000),
  b(5, "Espresso", "ml", 1, 134.6),
];
const RESEP = [r(10, "Mix Milk", { hasil: 120, satuan_hasil: "ml", setengah_jadi: true, kategori: "Setengah jadi" }), r(11, "Rasi Nara", { harga_jual: 18000 })];
const LINES = [
  l(10, { bahan: 1 }, 80), l(10, { bahan: 2 }, 20), l(10, { bahan: 3 }, 40),
  l(11, { bahan: 4 }, 20), l(11, { bahan: 5 }, 20), l(11, { sub: 10 }, 120),
];

describe("hpp", () => {
  const h = new Hpp(BAHAN, RESEP, LINES);
  it("prices a bahan per unit", () => expect(perUnit(BAHAN[1])).toBe(86));
  it("costs a bahan setengah jadi per ml", () => expect(h.unitCost(10)).toBeCloseTo((80 * 21.25 + 20 * 86 + 40 * 20000 / 19000) / 120, 6));
  it("matches the spreadsheet for Rasi Nara", () => {
    expect(Math.round(h.unitCost(11))).toBe(6634);
    expect(h.pct(11)).toBeCloseTo(6634 / 18000, 3);
  });
  it("lists line costs", () => expect(h.linesOf(11).map((c) => Math.round(c.cost))).toEqual([480, 2692, 3462]));
  it("finds where a sub recipe is used", () => expect(h.usedBy(10).map((x) => x.name)).toEqual(["Rasi Nara"]));
  it("does not loop on a recipe that uses itself", () => {
    const loop = new Hpp(BAHAN, [r(1, "A", { hasil: 2 })], [l(1, { sub: 1 }, 1), l(1, { bahan: 5 }, 2)]);
    expect(loop.unitCost(1)).toBeCloseTo(134.6);
  });
  it("has no percentage without a price", () => expect(h.pct(10)).toBeNull());
});

describe("readNum", () => {
  it("reads decimals with comma or dot", () => {
    expect(readNum("0,5")).toBe(0.5);
    expect(readNum("1.5")).toBe(1.5);
    expect(readNum("1.500")).toBe(1500);
    expect(readNum("43.000")).toBe(43000);
    expect(readNum("")).toBeNull();
    expect(readNum("abc")).toBeNaN();
  });
});

describe("sortResep", () => {
  it("puts setengah jadi first, then menu categories in menu order", () => {
    const s = sortResep([r(1, "Ayam", { kategori: "Makanan" }), r(2, "Latte", { kategori: "Kopi" }), r(3, "Mix", { kategori: "Setengah jadi" })]);
    expect(s.map((x) => x.name)).toEqual(["Mix", "Latte", "Ayam"]);
  });
});
