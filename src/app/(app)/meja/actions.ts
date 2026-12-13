"use server";

import { createClient } from "@/lib/supabase/server";
import { parseSeatMap, type SeatMap } from "@/lib/kursi";

type Result = { ok: true; map: SeatMap } | { ok: false; error: string };

/** The live map for staff, straight from the database (no cache), so two phones stay in step. */
export async function loadMap(): Promise<Result> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("kursi_publik");
  if (error) return { ok: false, error: error.message };
  return { ok: true, map: parseSeatMap(data) };
}

async function run(fn: string, args: Record<string, unknown>): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc(fn, args);
  if (error) return { ok: false, error: /masuk/i.test(error.message) ? "Silakan masuk lagi." : "Gagal menyimpan: " + error.message };
  return loadMap();
}

export async function setTerisi(tableId: number, occupied: number) {
  return run("kursi_set_terisi", { p_table: tableId, p_occupied: Math.max(0, Math.round(occupied)) });
}

export async function kosongkanSemua() {
  return run("kursi_kosongkan_semua", {});
}

export async function setBuka(open: boolean) {
  return run("kursi_set_buka", { p_open: open });
}
