"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const MIGRATION = "Fitur tukar shift belum aktif. Minta admin menjalankan 0028_tukar_shift.sql di Supabase.";

function back(path: string, error?: string): never {
  revalidatePath("/jadwal", "layout");
  redirect(error ? `${path}${path.includes("?") ? "&" : "?"}err=${encodeURIComponent(error)}` : path);
}

const msg = (e: { message: string; code?: string }) =>
  e.code === "PGRST202" || /function .* does not exist|Could not find the function/i.test(e.message) ? MIGRATION : e.message;

export async function requestSwap(form: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_swap", {
    p_date: String(form.get("date") ?? ""), p_teman: String(form.get("teman") ?? ""), p_alasan: String(form.get("alasan") ?? ""),
  });
  back("/jadwal?v=saya", error ? msg(error) : undefined);
}

export async function respondSwap(form: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("respond_swap", { p_id: Number(form.get("id")), p_ok: form.get("ok") === "1" });
  back("/jadwal?v=saya", error ? msg(error) : undefined);
}

export async function cancelSwap(form: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_swap", { p_id: Number(form.get("id")) });
  back("/jadwal?v=saya", error ? msg(error) : undefined);
}

export async function decideSwap(form: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_swap", { p_id: Number(form.get("id")), p_ok: form.get("ok") === "1" });
  const to = String(form.get("back") ?? "");
  back(/^\/jadwal(\/atur)?(\?[\w=&-]*)?$/.test(to) ? to : "/jadwal/atur", error ? msg(error) : undefined);
}
