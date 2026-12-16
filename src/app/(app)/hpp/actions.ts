"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/admin";
import { accountLabel } from "@/lib/staff";
import { readNum } from "@/lib/hpp";

async function adminClient() {
  const supabase = await createClient();
  if (!(await isAdmin(supabase))) redirect("/hpp");
  return supabase;
}

const text = (form: FormData, k: string) => String(form.get(k) ?? "").trim();
const num = (form: FormData, k: string) => readNum(text(form, k));
const fail = (path: string, msg: string): never => redirect(`${path}${path.includes("?") ? "&" : "?"}error=${encodeURIComponent(msg)}`);
const toResep = (id: FormDataEntryValue | null) => (id ? `/hpp?r=${id}#r${id}` : "/hpp");
const done = (path: string): never => {
  revalidatePath("/hpp", "layout");
  redirect(path);
};

export async function saveResep(form: FormData) {
  const supabase = await adminClient();
  const id = form.get("id");
  const name = text(form, "name");
  const harga = num(form, "harga_jual");
  const hasil = num(form, "hasil");
  if (!name) fail(toResep(id), "Nama resep wajib diisi.");
  if (Number.isNaN(harga) || Number.isNaN(hasil)) fail(toResep(id), "Harga atau hasil bukan angka.");
  const setengah = form.get("setengah_jadi") === "on";
  const data = {
    name,
    kategori: setengah ? "Setengah jadi" : text(form, "kategori") || "Lainnya",
    harga_jual: setengah || harga == null ? null : Math.round(harga),
    hasil: setengah ? hasil || 1 : 1,
    satuan_hasil: setengah ? text(form, "satuan_hasil") || "ml" : "porsi",
    setengah_jadi: setengah,
    catatan: text(form, "catatan") || null,
    aktif: id ? form.get("aktif") === "on" : true,
    updated_at: new Date().toISOString(),
  };
  if (id) {
    const { error } = await supabase.from("hpp_resep").update(data).eq("id", Number(id));
    if (error) fail(toResep(id), error.message);
    done(toResep(id));
  }
  const { data: row, error } = await supabase.from("hpp_resep").insert(data).select("id").single();
  if (error) fail("/hpp", error.code === "23505" ? "Nama itu sudah ada." : `${error.message}. Sudah jalankan 0026_hpp_resep.sql?`);
  done(toResep(String(row!.id)));
}

export async function deleteResep(form: FormData) {
  const supabase = await adminClient();
  const { error } = await supabase.from("hpp_resep").delete().eq("id", Number(form.get("id")));
  if (error) fail(toResep(form.get("id")), "Tidak bisa dihapus: bahan setengah jadi ini masih dipakai di resep lain.");
  done("/hpp");
}

export async function saveLine(form: FormData) {
  const supabase = await adminClient();
  const resepId = form.get("resep_id");
  const lineId = form.get("line_id");
  const qty = num(form, "qty");
  if (Number.isNaN(qty)) fail(toResep(resepId), "Takaran bukan angka.");
  if (lineId) {
    if (qty == null || qty === 0) await supabase.from("hpp_resep_lines").delete().eq("id", Number(lineId));
    else await supabase.from("hpp_resep_lines").update({ qty, catatan: text(form, "catatan") || null }).eq("id", Number(lineId));
  } else {
    // "b12" = bahan 12, "s3" = bahan setengah jadi 3
    const pick = text(form, "pick");
    if (!pick || qty == null) fail(toResep(resepId), "Pilih bahan dan isi takarannya.");
    const ref = Number(pick.slice(1));
    if (pick.startsWith("s") && ref === Number(resepId)) fail(toResep(resepId), "Resep tidak bisa memakai dirinya sendiri.");
    const { error } = await supabase.from("hpp_resep_lines").insert({
      resep_id: Number(resepId),
      bahan_id: pick.startsWith("b") ? ref : null,
      sub_id: pick.startsWith("s") ? ref : null,
      qty,
      catatan: text(form, "catatan") || null,
    });
    if (error) fail(toResep(resepId), error.message);
  }
  await supabase.from("hpp_resep").update({ updated_at: new Date().toISOString() }).eq("id", Number(resepId));
  done(toResep(resepId));
}

export async function deleteLine(form: FormData) {
  const supabase = await adminClient();
  const resepId = form.get("resep_id");
  await supabase.from("hpp_resep_lines").delete().eq("id", Number(form.get("line_id")));
  await supabase.from("hpp_resep").update({ updated_at: new Date().toISOString() }).eq("id", Number(resepId));
  done(toResep(resepId));
}

const toBahan = (id: FormDataEntryValue | null) => (id ? `/hpp/bahan?b=${id}#b${id}` : "/hpp/bahan");

export async function saveBahan(form: FormData) {
  const supabase = await adminClient();
  const id = form.get("id");
  const name = text(form, "name");
  const isi = num(form, "isi");
  const harga = num(form, "harga");
  if (!name || !text(form, "unit")) fail(toBahan(id), "Nama dan satuan wajib diisi.");
  if (isi == null || Number.isNaN(isi) || isi <= 0) fail(toBahan(id), "Isi kemasan harus angka lebih dari 0.");
  if (harga == null || Number.isNaN(harga) || harga < 0) fail(toBahan(id), "Harga kemasan harus angka.");
  const data = {
    name, unit: text(form, "unit"), isi, harga,
    kemasan: text(form, "kemasan") || null, catatan: text(form, "catatan") || null,
    updated_at: new Date().toISOString(),
  };
  const { data: { session } } = await supabase.auth.getSession();
  const by_name = accountLabel(session?.user.email) || null;
  let bahanId = id ? Number(id) : 0;
  let changed = true;
  if (id) {
    const { data: old } = await supabase.from("hpp_bahan").select("isi, harga").eq("id", bahanId).single();
    changed = !old || Number(old.isi) !== isi || Number(old.harga) !== harga;
    const { error } = await supabase.from("hpp_bahan").update(data).eq("id", bahanId);
    if (error) fail(toBahan(id), error.code === "23505" ? "Nama itu sudah dipakai bahan lain." : error.message);
  } else {
    const { data: row, error } = await supabase.from("hpp_bahan").insert(data).select("id").single();
    if (error) fail("/hpp/bahan", error.code === "23505" ? "Bahan itu sudah ada." : `${error.message}. Sudah jalankan 0026_hpp_resep.sql?`);
    bahanId = row!.id;
  }
  if (changed) await supabase.from("hpp_bahan_harga").insert({ bahan_id: bahanId, isi, harga, by_name });
  done(toBahan(String(bahanId)));
}

export async function deleteBahan(form: FormData) {
  const supabase = await adminClient();
  const id = Number(form.get("id"));
  // "Hapus juga dari resep": the bahan is taken out of every recipe that uses it first.
  if (form.get("force") === "1") await supabase.from("hpp_resep_lines").delete().eq("bahan_id", id);
  const { error } = await supabase.from("hpp_bahan").delete().eq("id", id);
  if (error) fail(toBahan(form.get("id")), "Tidak bisa dihapus: bahan ini masih dipakai di resep.");
  done("/hpp/bahan");
}
