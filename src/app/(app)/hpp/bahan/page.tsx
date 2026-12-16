import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/admin";
import { perUnit } from "@/lib/hpp";
import { SubmitButton } from "@/components/SubmitButton";
import { deleteBahan, saveBahan } from "../actions";
import { fmt, loadHpp, rp } from "../data";

export const dynamic = "force-dynamic";

type Harga = { bahan_id: number; isi: number; harga: number; by_name: string | null; at: string };
const tgl = (iso: string) => new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });

export default async function HargaBahan({ searchParams }: { searchParams: Promise<{ b?: string; error?: string; q?: string }> }) {
  const { b: openId, error, q } = await searchParams;
  const supabase = await createClient();
  if (!(await isAdmin(supabase))) {
    return (
      <section className="panel">
        <h2>Harga bahan</h2>
        <p className="muted">Halaman ini hanya untuk pemilik/admin.</p>
      </section>
    );
  }
  const [{ error: loadError, bahan, resep, lines }, { data: hist }] = await Promise.all([
    loadHpp(supabase),
    supabase.from("hpp_bahan_harga").select("bahan_id, isi, harga, by_name, at").order("at", { ascending: false }).limit(1000),
  ]);
  if (loadError) {
    return (
      <section className="panel">
        <h2>Harga bahan</h2>
        <p className="error">Data belum bisa dibaca. Sudah jalankan <b>0026_hpp_resep.sql</b> di Supabase?</p>
      </section>
    );
  }
  const history = (hist ?? []) as Harga[];
  const resepName = new Map(resep.map((r) => [r.id, r.name]));
  const search = (q ?? "").trim().toLowerCase();
  const shown = search ? bahan.filter((b) => b.name.toLowerCase().includes(search)) : bahan;

  return (
    <>
      <Link className="back" href="/hpp">← Resep &amp; HPP</Link>
      <p className="eyebrow">Resep &amp; HPP</p>
      <h2 className="big">Harga bahan</h2>
      <p className="help">
        Isi harga beli satu kemasan dan isinya (mis. Max creamer: isi <b>500</b> gr, harga <b>43000</b>). Harga per gram/ml
        dihitung otomatis, dan HPP semua menu yang memakai bahan itu ikut berubah. Setiap perubahan harga tersimpan di riwayat.
      </p>
      {error && <p className="error">{error}</p>}

      <div className="row" style={{ marginBottom: 8 }}>
        <a className="btn" href="#tambah">+ Tambah bahan baru</a>
      </div>
      <form className="panel row" method="get">
        <label className="f" style={{ flex: "1 1 200px" }}>Cari bahan<input name="q" defaultValue={q ?? ""} placeholder="creamer" /></label>
        <SubmitButton className="btn small">Cari</SubmitButton>
      </form>

      <div className="group">
        {shown.map((b) => {
          const own = history.filter((h) => h.bahan_id === b.id);
          const used = [...new Set(lines.filter((l) => l.bahan_id === b.id).map((l) => resepName.get(l.resep_id)))].filter(Boolean);
          const flag = b.catatan && /belum ada|perkiraan|cek|asumsi|dianggap/i.test(b.catatan);
          return (
            <details key={b.id} id={`b${b.id}`} className="panel" open={openId === String(b.id)}>
              <summary className="row">
                <b>{b.name}</b>
                <span className="muted small">{rp(b.harga)} / {b.kemasan || `${fmt(b.isi)} ${b.unit}`} = Rp{fmt(perUnit(b))}/{b.unit}</span>
                <span className="spacer" />
                {flag && <span className="pill warn">cek</span>}
              </summary>
              {b.catatan && <p className="help">{b.catatan}</p>}
              <form action={saveBahan} className="row" style={{ marginTop: 8 }}>
                <input type="hidden" name="id" value={b.id} />
                <label className="f" style={{ flex: "2 1 160px" }}>Nama<input name="name" defaultValue={b.name} required /></label>
                <label className="f" style={{ flex: "1 1 70px" }}>Satuan<input name="unit" defaultValue={b.unit} required /></label>
                <label className="f" style={{ flex: "1 1 80px" }}>Isi kemasan<input name="isi" defaultValue={fmt(b.isi)} inputMode="decimal" required /></label>
                <label className="f" style={{ flex: "1 1 90px" }}>Harga kemasan<input name="harga" defaultValue={fmt(b.harga)} inputMode="decimal" required /></label>
                <label className="f" style={{ flex: "1 1 120px" }}>Kemasan<input name="kemasan" defaultValue={b.kemasan ?? ""} placeholder="pack 500 gr" /></label>
                <label className="f" style={{ flex: "3 1 220px" }}>Catatan (sumber harga)<input name="catatan" defaultValue={b.catatan ?? ""} /></label>
                <SubmitButton className="btn small">Simpan</SubmitButton>
              </form>
              <p className="muted small" style={{ marginTop: 8 }}>Dipakai di: {used.length ? used.join(", ") : "belum dipakai di resep"}</p>
              {own.length > 0 && (
                <>
                  <p className="small" style={{ marginTop: 8 }}><b>Riwayat harga</b></p>
                  <ul className="list">
                    {own.slice(0, 10).map((h, i) => (
                      <li key={i} className="list-row small">
                        <span>{tgl(h.at)}{h.by_name ? ` · ${h.by_name}` : ""}</span>
                        <span>{rp(h.harga)} / {fmt(h.isi)} {b.unit} = Rp{fmt(perUnit(h))}/{b.unit}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <details style={{ marginTop: 8 }}>
                <summary className="muted small">Hapus bahan ini</summary>
                <form action={deleteBahan} className="row">
                  <input type="hidden" name="id" value={b.id} />
                  {used.length > 0 && <input type="hidden" name="force" value="1" />}
                  <span className="small">
                    {used.length
                      ? `Bahan ini juga akan dihapus dari ${used.length} resep (${used.join(", ")}), dan HPP-nya ikut turun.`
                      : "Bahan dan riwayat harganya dihapus."}
                  </span>
                  <SubmitButton className="btn danger small" pendingText="Menghapus…">Ya, hapus</SubmitButton>
                </form>
              </details>
            </details>
          );
        })}
      </div>

      <form id="tambah" action={saveBahan} className="panel" style={{ marginTop: 18 }}>
        <h3>Tambah bahan baru</h3>
        <div className="row">
          <label className="f" style={{ flex: "2 1 160px" }}>Nama<input name="name" required placeholder="Milklife Lactose Free" /></label>
          <label className="f" style={{ flex: "1 1 70px" }}>Satuan pakai<input name="unit" required placeholder="ml" list="unit-list" /></label>
          <label className="f" style={{ flex: "1 1 80px" }}>Isi kemasan<input name="isi" required inputMode="decimal" placeholder="1000" /></label>
          <label className="f" style={{ flex: "1 1 90px" }}>Harga kemasan<input name="harga" required inputMode="decimal" placeholder="29600" /></label>
          <label className="f" style={{ flex: "1 1 120px" }}>Kemasan<input name="kemasan" placeholder="1 L" /></label>
          <label className="f" style={{ flex: "3 1 220px" }}>Catatan (sumber harga)<input name="catatan" /></label>
        </div>
        <datalist id="unit-list">{["gr", "ml", "pcs", "porsi", "slice"].map((u) => <option key={u} value={u} />)}</datalist>
        <SubmitButton className="btn" pendingText="Menambah…">Tambah bahan</SubmitButton>
      </form>
    </>
  );
}
