import type { SupabaseClient } from "@supabase/supabase-js";
import { Hpp, type Bahan, type Resep, type ResepLine } from "@/lib/hpp";

export async function loadHpp(supabase: SupabaseClient) {
  const [b, r, l] = await Promise.all([
    supabase.from("hpp_bahan").select("*").order("name"),
    supabase.from("hpp_resep").select("*"),
    supabase.from("hpp_resep_lines").select("*").order("id"),
  ]);
  const error = b.error ?? r.error ?? l.error;
  const bahan = (b.data ?? []) as Bahan[];
  const resep = (r.data ?? []) as Resep[];
  const lines = (l.data ?? []) as ResepLine[];
  return { error, bahan, resep, lines, hpp: new Hpp(bahan, resep, lines) };
}

export const rp = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
export const fmt = (n: number) => Number(n).toLocaleString("id-ID", { maximumFractionDigits: 2 });
export const pctLabel = (p: number) => `${Math.round(p * 100)}%`;
