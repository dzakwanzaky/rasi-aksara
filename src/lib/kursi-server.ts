import { createClient } from "@supabase/supabase-js";
import { configProblem, supabaseKey, supabaseUrl } from "./supabase/env";
import { parseSeatMap, type SeatMap } from "./kursi";

/** The public seat map, read with the public key and no login (kursi_publik(), migration 0025). */
export async function loadPublicMap(): Promise<{ map: SeatMap } | { error: string }> {
  if (configProblem()) return { error: "Belum tersambung ke database." };
  const supabase = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await supabase.rpc("kursi_publik");
  if (error) {
    console.error("kursi_publik failed", error);
    return { error: "Data kursi belum tersedia." };
  }
  return { map: parseSeatMap(data) };
}
