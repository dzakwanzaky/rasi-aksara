"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isShape } from "@/lib/kursi";

function back(key: "ok" | "err", msg: string): never {
  redirect(`/meja/atur?${key}=${encodeURIComponent(msg)}#${key}`);
}

async function admin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data } = await supabase.from("app_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (!data) back("err", "Hanya admin yang bisa mengatur denah.");
  return supabase;
}

const int = (f: FormData, k: string, min: number, max: number, d: number) => {
  const n = Math.round(Number(String(f.get(k) ?? "").replace(",", ".")));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d;
};

function done(msg: string): never {
  revalidatePath("/meja/atur");
  revalidatePath("/meja");
  revalidatePath("/kursi");
  back("ok", msg);
}

export async function saveZone(f: FormData) {
  const supabase = await admin();
  const id = Number(f.get("id") ?? 0);
  const name = String(f.get("name") ?? "").trim();
  if (!name) back("err", "Isi nama area.");
  const row = { name, cols: int(f, "cols", 1, 12, 6), rows: int(f, "rows", 1, 20, 4), ...(f.has("sort") ? { sort: int(f, "sort", 0, 99, 0) } : {}) };
  const { error } = id ? await supabase.from("seat_zones").update(row).eq("id", id) : await supabase.from("seat_zones").insert(row);
  if (error) back("err", error.message);
  done(id ? `Area "${name}" disimpan.` : `Area "${name}" ditambahkan.`);
}

export async function deleteZone(f: FormData) {
  const supabase = await admin();
  const id = Number(f.get("id") ?? 0);
  const { error } = await supabase.from("seat_zones").delete().eq("id", id);
  if (error) back("err", error.message);
  done("Area dan meja di dalamnya dihapus.");
}

export async function saveTable(f: FormData) {
  const supabase = await admin();
  const id = Number(f.get("id") ?? 0);
  const zone_id = Number(f.get("zone_id") ?? 0);
  const label = String(f.get("label") ?? "").trim();
  const shape = String(f.get("shape") ?? "kotak");
  if (!label) back("err", "Isi nama meja.");
  if (!isShape(shape)) back("err", "Bentuk meja tidak dikenal.");
  const { data: zone } = await supabase.from("seat_zones").select("cols, rows").eq("id", zone_id).maybeSingle();
  if (!zone) back("err", "Area tidak ditemukan.");
  // Keep the box inside the area's grid.
  const w = int(f, "w", 1, zone.cols, 1), h = int(f, "h", 1, zone.rows, 1);
  const x = int(f, "x", 1, zone.cols - w + 1, 1), y = int(f, "y", 1, zone.rows - h + 1, 1);
  const seats = shape === "penanda" ? 0 : int(f, "seats", 1, 30, 2);
  const row = { zone_id, label, shape, seats, x, y, w, h };
  let error;
  if (id) {
    const { data: cur } = await supabase.from("seat_tables").select("occupied").eq("id", id).maybeSingle();
    ({ error } = await supabase.from("seat_tables").update({ ...row, occupied: Math.min(cur?.occupied ?? 0, seats) }).eq("id", id));
  } else {
    ({ error } = await supabase.from("seat_tables").insert(row));
  }
  if (error) back("err", error.message);
  done(id ? `"${label}" disimpan.` : `"${label}" ditambahkan.`);
}

export async function deleteTable(f: FormData) {
  const supabase = await admin();
  const id = Number(f.get("id") ?? 0);
  const { error } = await supabase.from("seat_tables").delete().eq("id", id);
  if (error) back("err", error.message);
  done("Meja dihapus.");
}
