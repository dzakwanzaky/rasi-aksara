// Cek kursi kosong live (migration 0025). Shared by the staff page /meja and the public page /kursi.

export type Shape = "kotak" | "bulat" | "sofa" | "bar" | "penanda";
export type Zone = { id: number; name: string; cols: number; rows: number };
export type SeatTable = {
  id: number; zone_id: number; label: string; shape: Shape; seats: number;
  x: number; y: number; w: number; h: number; occupied: number;
};
export type SeatMap = { open: boolean; updated_at: string | null; zones: Zone[]; tables: SeatTable[] };

export const SHAPES: { id: Shape; label: string }[] = [
  { id: "kotak", label: "Meja kotak" },
  { id: "bulat", label: "Meja bulat" },
  { id: "sofa", label: "Sofa" },
  { id: "bar", label: "Kursi bar" },
  { id: "penanda", label: "Penanda (kasir, pintu, dll)" },
];

export const isShape = (s: unknown): s is Shape => SHAPES.some((x) => x.id === s);

/** After this long without any tap from staff, the public page says the numbers may be out of date. */
export const STALE_MINUTES = 120;

export const hasSeats = (t: SeatTable) => t.shape !== "penanda" && t.seats > 0;

export type TableState = "kosong" | "sebagian" | "penuh" | "penanda";

export function tableState(t: SeatTable): TableState {
  if (!hasSeats(t)) return "penanda";
  if (t.occupied <= 0) return "kosong";
  if (t.occupied >= t.seats) return "penuh";
  return "sebagian";
}

export function totals(tables: SeatTable[]) {
  let seats = 0, occupied = 0, freeTables = 0, tablesWithSeats = 0;
  for (const t of tables) {
    if (!hasSeats(t)) continue;
    tablesWithSeats++;
    seats += t.seats;
    const o = Math.min(Math.max(t.occupied, 0), t.seats);
    occupied += o;
    if (o === 0) freeTables++;
  }
  return { seats, occupied, free: seats - occupied, freeTables, tables: tablesWithSeats };
}

/** "baru saja", "5 menit lalu", "2 jam lalu", or a Jakarta date and time for older updates. */
export function agoText(iso: string | null, now = new Date()): string {
  if (!iso) return "belum pernah";
  const min = Math.floor((now.getTime() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "baru saja";
  if (min < 60) return `${min} menit lalu`;
  if (min < 24 * 60) return `${Math.floor(min / 60)} jam lalu`;
  return new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    .format(new Date(iso)).replace(/\./g, ":");
}

export function isStale(iso: string | null, now = new Date()) {
  return !iso || now.getTime() - new Date(iso).getTime() > STALE_MINUTES * 60000;
}

/** Jakarta clock time of an update, e.g. "14:05". */
export const clockText = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)) : "–";

/** Reads the JSON from kursi_publik() defensively. */
export function parseSeatMap(raw: unknown): SeatMap {
  const r = (raw ?? {}) as Partial<SeatMap>;
  const num = (v: unknown, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
  return {
    open: r.open !== false,
    updated_at: typeof r.updated_at === "string" ? r.updated_at : null,
    zones: (Array.isArray(r.zones) ? r.zones : []).map((z) => ({
      id: num(z.id), name: String(z.name ?? ""), cols: num(z.cols, 6), rows: num(z.rows, 4),
    })),
    tables: (Array.isArray(r.tables) ? r.tables : []).map((t) => ({
      id: num(t.id), zone_id: num(t.zone_id), label: String(t.label ?? ""), shape: isShape(t.shape) ? t.shape : "kotak",
      seats: num(t.seats), x: num(t.x, 1), y: num(t.y, 1), w: num(t.w, 1), h: num(t.h, 1), occupied: num(t.occupied),
    })),
  };
}

/** Tables whose boxes overlap another in the same area: shown to the admin as a warning. */
export function overlaps(tables: SeatTable[]): Set<number> {
  const bad = new Set<number>();
  for (let i = 0; i < tables.length; i++)
    for (let j = i + 1; j < tables.length; j++) {
      const a = tables[i], b = tables[j];
      if (a.zone_id !== b.zone_id) continue;
      if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) { bad.add(a.id); bad.add(b.id); }
    }
  return bad;
}
