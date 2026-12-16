/** Resep & HPP per menu (migration 0025). Pure helpers so the numbers can be tested. */

export type Bahan = { id: number; name: string; unit: string; isi: number; harga: number; kemasan: string | null; catatan: string | null; updated_at?: string };
export type Resep = {
  id: number; name: string; kategori: string; harga_jual: number | null; hasil: number; satuan_hasil: string;
  setengah_jadi: boolean; catatan: string | null; aktif: boolean; urutan: number;
};
export type ResepLine = { id: number; resep_id: number; bahan_id: number | null; sub_id: number | null; qty: number; catatan: string | null };

/** Category order on the page; anything else comes after, alphabetically. */
export const KATEGORI = ["Setengah jadi", "Kopi", "Signature", "Non-kopi", "Tea", "Makanan", "Snack"];

export const perUnit = (b: Pick<Bahan, "isi" | "harga">) => (b.isi > 0 ? Number(b.harga) / Number(b.isi) : 0);

/** Reads "0,5", "1.5", "20" → number. Empty → null, junk → NaN. */
export function readNum(v: string): number | null {
  const s = v.trim().replace(/\s/g, "");
  if (!s) return null;
  // "1.500" (thousands) vs "1.5" (decimal): a dot followed by exactly 3 digits is thousands.
  const t = /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s) ? s.replace(/\./g, "").replace(",", ".") : s.replace(",", ".");
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}

export type Costed = { line: ResepLine; name: string; unit: string; cost: number };

export class Hpp {
  private bahan: Map<number, Bahan>;
  private resep: Map<number, Resep>;
  private lines: Map<number, ResepLine[]>;
  private memo = new Map<number, number>();

  constructor(bahan: Bahan[], resep: Resep[], lines: ResepLine[]) {
    this.bahan = new Map(bahan.map((b) => [b.id, b]));
    this.resep = new Map(resep.map((r) => [r.id, r]));
    this.lines = new Map();
    for (const l of lines) this.lines.set(l.resep_id, [...(this.lines.get(l.resep_id) ?? []), l]);
  }

  linesOf(resepId: number): Costed[] {
    return (this.lines.get(resepId) ?? []).map((l) => {
      if (l.bahan_id != null) {
        const b = this.bahan.get(l.bahan_id);
        return { line: l, name: b?.name ?? "?", unit: b?.unit ?? "", cost: b ? Number(l.qty) * perUnit(b) : 0 };
      }
      const s = this.resep.get(l.sub_id!);
      return { line: l, name: s?.name ?? "?", unit: s?.satuan_hasil ?? "", cost: s ? Number(l.qty) * this.unitCost(s.id) : 0 };
    });
  }

  /** Total cost of one batch of the recipe. */
  total(resepId: number, seen: Set<number> = new Set()): number {
    if (seen.has(resepId)) return 0; // a recipe that uses itself counts as nothing instead of looping
    seen.add(resepId);
    let t = 0;
    for (const l of this.lines.get(resepId) ?? []) {
      if (l.bahan_id != null) {
        const b = this.bahan.get(l.bahan_id);
        if (b) t += Number(l.qty) * perUnit(b);
      } else if (l.sub_id != null) {
        const s = this.resep.get(l.sub_id);
        if (s && s.hasil > 0) t += (Number(l.qty) * this.total(s.id, new Set(seen))) / Number(s.hasil);
      }
    }
    return t;
  }

  /** Cost per portion (menus) or per ml/gr (bahan setengah jadi). */
  unitCost(resepId: number): number {
    if (!this.memo.has(resepId)) {
      const r = this.resep.get(resepId);
      this.memo.set(resepId, r && r.hasil > 0 ? this.total(resepId) / Number(r.hasil) : 0);
    }
    return this.memo.get(resepId)!;
  }

  /** HPP as a share of the selling price, or null without a price. */
  pct(resepId: number): number | null {
    const r = this.resep.get(resepId);
    return r?.harga_jual ? this.unitCost(resepId) / r.harga_jual : null;
  }

  /** Recipes that use this bahan setengah jadi, directly or through another one. */
  usedBy(subId: number): Resep[] {
    return [...this.resep.values()].filter((r) => (this.lines.get(r.id) ?? []).some((l) => l.sub_id === subId));
  }
}

/** HPP above this share of the price is flagged. */
export const HPP_BATAS = 0.4;

export function sortResep(rs: Resep[]): Resep[] {
  const k = (c: string) => (KATEGORI.includes(c) ? KATEGORI.indexOf(c) : KATEGORI.length);
  return [...rs].sort((a, b) => k(a.kategori) - k(b.kategori) || a.kategori.localeCompare(b.kategori) || a.urutan - b.urutan || a.name.localeCompare(b.name));
}
