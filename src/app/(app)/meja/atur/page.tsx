import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/admin";
import { SubmitButton } from "@/components/SubmitButton";
import { SeatMapView } from "@/components/SeatMapView";
import { SHAPES, overlaps, parseSeatMap, type SeatTable, type Zone } from "@/lib/kursi";
import { deleteTable, deleteZone, saveTable, saveZone } from "./actions";

export const dynamic = "force-dynamic";

function TableForm({ t, zone }: { t?: SeatTable; zone: Zone }) {
  return (
    <form action={saveTable} className="mj-tform">
      {t && <input type="hidden" name="id" value={t.id} />}
      <input type="hidden" name="zone_id" value={zone.id} />
      <label className="f mj-name">Nama<input name="label" defaultValue={t?.label ?? ""} placeholder="Meja 5" required /></label>
      <label className="f mj-shape">Bentuk
        <select name="shape" defaultValue={t?.shape ?? "kotak"}>
          {SHAPES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </label>
      <label className="f">Kursi<input name="seats" type="number" inputMode="numeric" min={0} max={30} defaultValue={t?.seats ?? 2} /></label>
      <label className="f">Kolom<input name="x" type="number" inputMode="numeric" min={1} max={zone.cols} defaultValue={t?.x ?? 1} /></label>
      <label className="f">Baris<input name="y" type="number" inputMode="numeric" min={1} max={zone.rows} defaultValue={t?.y ?? 1} /></label>
      <label className="f">Lebar<input name="w" type="number" inputMode="numeric" min={1} max={zone.cols} defaultValue={t?.w ?? 1} /></label>
      <label className="f">Tinggi<input name="h" type="number" inputMode="numeric" min={1} max={zone.rows} defaultValue={t?.h ?? 1} /></label>
      <div className="row mj-act">
        <SubmitButton className={`btn small ${t ? "" : "primary"}`}>{t ? "Simpan" : "Tambah"}</SubmitButton>
        {t && <SubmitButton className="btn small danger" formAction={deleteTable} pendingText="Menghapus…">Hapus</SubmitButton>}
      </div>
    </form>
  );
}

export default async function AturDenah({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const [{ data, error }, admin] = await Promise.all([supabase.rpc("kursi_publik"), isAdmin(supabase)]);
  if (!admin) redirect("/meja");
  if (error) {
    return (
      <div className="start">
        <h2 className="big">Kursi belum siap</h2>
        <p className="help">Jalankan file <code>0025_kursi.sql</code> di Supabase (SQL Editor), lalu buka halaman ini lagi.</p>
      </div>
    );
  }
  const map = parseSeatMap(data);
  const warn = overlaps(map.tables);

  return (
    <>
      <div className="bar">
        <div>
          <p className="eyebrow"><Link href="/meja">Meja</Link> / Atur denah</p>
          <h2 className="big" style={{ margin: 0 }}>Atur denah</h2>
        </div>
      </div>
      {params.ok && <p id="ok" className="note">{params.ok}</p>}
      {params.err && <p id="err" className="error">{params.err}</p>}
      <p className="help">
        Tiap area adalah kotak-kotak (kolom × baris). Letakkan meja dengan <b>Kolom</b> (dari kiri) dan <b>Baris</b> (dari atas).
        <b> Lebar</b>/<b>Tinggi</b> = berapa kotak yang dipakai, misal meja panjang lebar 2. Penanda (kasir, pintu, tangga) tidak punya kursi,
        hanya membantu tamu membaca denah.
      </p>
      {warn.size > 0 && <p className="note small">Ada meja yang saling tumpuk (garis merah putus-putus). Geser kolom/barisnya.</p>}

      <section className="panel">
        <p className="eyebrow">Pratinjau (seperti yang dilihat tamu)</p>
        <SeatMapView map={map} warn={warn} />
      </section>

      {map.zones.map((z) => (
        <section key={z.id} className="panel">
          <form action={saveZone} className="formgrid mj-zform">
            <input type="hidden" name="id" value={z.id} />
            <label className="f">Nama area<input name="name" defaultValue={z.name} required /></label>
            <label className="f">Kolom<input name="cols" type="number" inputMode="numeric" min={1} max={12} defaultValue={z.cols} /></label>
            <label className="f">Baris<input name="rows" type="number" inputMode="numeric" min={1} max={20} defaultValue={z.rows} /></label>
            <div className="row mj-act">
              <SubmitButton className="btn small">Simpan area</SubmitButton>
              <SubmitButton className="btn small danger" formAction={deleteZone} pendingText="Menghapus…">Hapus area</SubmitButton>
            </div>
          </form>
          <h3 className="mj-h">Meja di {z.name}</h3>
          {map.tables.filter((t) => t.zone_id === z.id).map((t) => <TableForm key={t.id} t={t} zone={z} />)}
          <p className="eyebrow" style={{ marginTop: 12 }}>Tambah meja</p>
          <TableForm zone={z} />
        </section>
      ))}

      <section className="panel">
        <p className="eyebrow">Tambah area (misal Lantai 2, Teras, Smoking)</p>
        <form action={saveZone} className="formgrid">
          <label className="f">Nama area<input name="name" required placeholder="Teras" /></label>
          <label className="f">Kolom<input name="cols" type="number" min={1} max={12} defaultValue={6} /></label>
          <label className="f">Baris<input name="rows" type="number" min={1} max={20} defaultValue={3} /></label>
          <input type="hidden" name="sort" value={map.zones.length + 1} />
          <div className="row mj-act"><SubmitButton className="btn small primary">Tambah area</SubmitButton></div>
        </form>
      </section>
    </>
  );
}
