import type { SupabaseClient } from "@supabase/supabase-js";
import type { Shift } from "./absen";

export type Plan =
  | { kind: "jadwal"; shift: Shift }
  | { kind: "libur" }
  | { kind: "tanpa-jadwal" }
  /** Nobody has a schedule for today (month not uploaded yet): staff pick the shift themselves, as before. */
  | { kind: "bebas" };

/** Today's shift for this login from the schedule (Jadwal). Swapping shifts = the admin changes the schedule. */
export async function planFor(supabase: SupabaseClient, username: string, today: string): Promise<Plan> {
  const { data, error } = await supabase.from("shift_schedule").select("username, shift").eq("work_date", today);
  if (error || !data?.length) return { kind: "bebas" };
  const mine = data.find((r) => r.username === username);
  if (!mine) return { kind: "tanpa-jadwal" };
  return mine.shift === "pagi" || mine.shift === "malam" ? { kind: "jadwal", shift: mine.shift } : { kind: "libur" };
}

export const planProblem = (p: Plan, name: string): string | null =>
  p.kind === "libur" ? `Jadwal ${name} hari ini LIBUR, jadi tidak bisa absen. Tukar shift harus diizinkan admin dulu (admin mengubah jadwal).`
  : p.kind === "tanpa-jadwal" ? `${name} tidak ada di jadwal hari ini. Minta admin menambahkan jadwalmu dulu.`
  : null;
