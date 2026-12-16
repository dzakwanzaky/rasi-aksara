import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/admin";
import { HPP_BATAS, KATEGORI, sortResep, type Resep } from "@/lib/hpp";
import { SubmitButton } from "@/components/SubmitButton";
import { deleteLine, deleteResep, saveLine, saveResep } from "./actions";
import { fmt, loadHpp, pctLabel, rp } from "./data";

export const dynamic = "force-dynamic";

export default async function HppPage({ searchParams }: { searchParams: Promise<{ r?: string; error?: string }> }) {
  const { r: openId, error } = await searchParams;
  const supabase = await createClient();
  if (!(await isAdmin(supabase))) {
    return (
      <section className="panel">
        <h2>Resep &amp; HPP</h2>
        <p className="muted">Halaman ini hanya untuk pemilik/admin.</p>
      </section>
    );
  }
  const { error: loadError, bahan, resep, hpp } = await loadHpp(supabase);
  if (loadError) {
    return (
      <section className="panel">
        <h2>Resep &amp; HPP</h2>
        <p className="error">Data belum bisa dibaca. Sudah jalankan <b>0026_hpp_resep.sql</b> di Supabase?</p>
      </section>
    );
  }
  const sorted = sortResep(resep);
  const active = sorted.filter((r) => r.aktif);
  const menus = active.filter((r) => !r.setengah_jadi);
  const priced = menus.filter((m) => m.harga_jual);
  const high = priced.filter((m) => (hpp.pct(m.id) ?? 0) > HPP_BATAS);
  const avg = priced.length ? priced.reduce((s, m) => s + (hpp.pct(m.id) ?? 0), 0) / priced.length : 0;
  const groups = [...new Set(active.map((r) => r.kategori))];
  const inactive = sorted.filter((r) => !r.aktif);
  const subs = sorted.filter((r) => r.setengah_jadi);
  const kategoriList = [...new Set([...KATEGORI.filter((k) => k !== "Setengah jadi"), ...menus.map((m) => m.kategori)])];

  const card = (r: Resep) => {
    const unit = hpp.unitCost(r.id);
    const pct = hpp.pct(r.id);
    const rows = hpp.linesOf(r.id);
    const usedBy = r.setengah_jadi ? hpp.usedBy(r.id) : [];
    return (
      <details key={r.id} id={`r${r.id}`} className="panel" open={openId === String(r.id)}>
        <summary className="row">
          <b>{r.name}</b>
          <span className="muted small">
            {r.setengah_jadi
              ? `Rp${fmt(unit)}/${r.satuan_hasil} · hasil ${fmt(r.hasil)} ${r.satuan_hasil}`
              : `HPP ${rp(unit)}${r.harga_jual ? ` · jual ${rp(r.harga_jual)}` : " · harga jual kosong"}`}
          </span>
          <span className="spacer" />
          {pct != null && <span className={`pill${pct > HPP_BATAS ? " warn" : ""}`}>{pctLabel(pct)}</span>}
        </summary>

        {r.catatan && <p className="help">{r.catatan}</p>}
        <table style={{ marginBlock: 8 }}>
          <thead>
            <tr><th style={{ textAlign: "left" }}>Bahan</th><th style={{ textAlign: "right" }}>Takaran</th><th style={{ textAlign: "right" }}>Biaya</th></tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.line.id}>
                <td>
                  {c.line.sub_id ? <a href={`#r${c.line.sub_id}`}>{c.name}</a> : c.name}
                  {c.line.catatan && <div className="muted small">{c.line.catatan}</div>}
                </td>
                <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>{fmt(c.line.qty)} {c.unit}</td>
                <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>{rp(c.cost)}</td>
              </tr>
            ))}
            <tr>
              <td><b>Total{r.setengah_jadi ? ` (hasil ${fmt(r.hasil)} ${r.satuan_hasil})` : ""}</b></td>
              <td />
              <td style={{ textAlign: "right" }}><b>{rp(hpp.total(r.id))}</b></td>
            </tr>
          </tbody>
        </table>
        {!r.setengah_jadi && r.harga_jual ? (
          <p className="small">Laba kotor per porsi: <b>{rp(r.harga_jual - unit)}</b></p>
        ) : null}
        {usedBy.length > 0 && <p className="muted small">Dipakai di: {usedBy.map((u) => u.name).join(", ")}</p>}

        <p className="small" style={{ marginTop: 10 }}><b>Ubah / hapus bahan di resep ini</b></p>
        <ul className="list">
          {rows.map((c) => (
            <li key={c.line.id} className="list-row" style={{ flexWrap: "wrap", gap: 6 }}>
              <span style={{ flex: "1 1 140px" }}>{c.name} <span className="muted small">({c.unit})</span></span>
              <form action={saveLine} className="row minform">
                <input type="hidden" name="resep_id" value={r.id} />
                <input type="hidden" name="line_id" value={c.line.id} />
                <input name="qty" defaultValue={fmt(c.line.qty)} inputMode="decimal" aria-label={`Takaran ${c.name}`} style={{ width: 72 }} />
                <input name="catatan" defaultValue={c.line.catatan ?? ""} placeholder="catatan" aria-label={`Catatan ${c.name}`} style={{ width: 110 }} />
                <SubmitButton className="btn small">Simpan</SubmitButton>
              </form>
              <form action={deleteLine}>
                <input type="hidden" name="resep_id" value={r.id} />
                <input type="hidden" name="line_id" value={c.line.id} />
                <SubmitButton className="btn danger small" pendingText="…">Hapus</SubmitButton>
              </form>
            </li>
          ))}
        </ul>
        <form action={saveLine} className="row" style={{ marginTop: 8 }}>
          <input type="hidden" name="resep_id" value={r.id} />
          <label className="f" style={{ flex: "2 1 180px" }}>Tambah bahan ke resep
            <select name="pick" required defaultValue="">
              <option value="" disabled>Pilih bahan</option>
              <optgroup label="Bahan setengah jadi">
                {subs.filter((s) => s.id !== r.id).map((s) => <option key={s.id} value={`s${s.id}`}>{s.name} ({s.satuan_hasil})</option>)}
              </optgroup>
              <optgroup label="Bahan">
                {bahan.map((b) => <option key={b.id} value={`b${b.id}`}>{b.name} ({b.unit})</option>)}
              </optgroup>
            </select>
          </label>
          <label className="f" style={{ flex: "1 1 80px" }}>Takaran<input name="qty" required inputMode="decimal" placeholder="20" /></label>
          <label className="f" style={{ flex: "1 1 120px" }}>Catatan<input name="catatan" /></label>
          <SubmitButton className="btn small" pendingText="Menambah…">Tambah</SubmitButton>
        </form>
        <p className="help">Bahan belum ada di daftar? <Link href="/hpp/bahan#tambah">Tambah bahan baru</Link> dulu, lalu pilih di sini.</p>

        <details style={{ marginTop: 8 }}>
          <summary className="muted small">Ubah nama, harga jual, kategori</summary>
          <form action={saveResep} className="row" style={{ marginTop: 8 }}>
            <input type="hidden" name="id" value={r.id} />
            {r.setengah_jadi && <input type="hidden" name="setengah_jadi" value="on" />}
            <label className="f" style={{ flex: "2 1 160px" }}>Nama<input name="name" defaultValue={r.name} required /></label>
            {r.setengah_jadi ? (
              <>
                <label className="f" style={{ flex: "1 1 80px" }}>Hasil 1x bikin<input name="hasil" defaultValue={fmt(r.hasil)} inputMode="decimal" /></label>
                <label className="f" style={{ flex: "1 1 70px" }}>Satuan<input name="satuan_hasil" defaultValue={r.satuan_hasil} /></label>
              </>
            ) : (
              <>
                <label className="f" style={{ flex: "1 1 90px" }}>Harga jual<input name="harga_jual" defaultValue={r.harga_jual ?? ""} inputMode="numeric" /></label>
                <label className="f" style={{ flex: "1 1 110px" }}>Kategori
                  <input name="kategori" defaultValue={r.kategori} list="kategori-list" />
                </label>
              </>
            )}
            <label className="f" style={{ flex: "3 1 220px" }}>Catatan<input name="catatan" defaultValue={r.catatan ?? ""} /></label>
            <label className="row small" style={{ gap: 6 }}><input type="checkbox" name="aktif" defaultChecked={r.aktif} /> Masih dijual / dipakai</label>
            <SubmitButton className="btn small">Simpan</SubmitButton>
          </form>
          <details style={{ marginTop: 8 }}>
            <summary className="muted small">Hapus resep ini</summary>
            <form action={deleteResep} className="row">
              <input type="hidden" name="id" value={r.id} />
              <span className="small">Resep dan semua takarannya dihapus permanen. Kalau menu cuma tidak dijual lagi, cukup hilangkan centang &quot;Masih dijual&quot;.</span>
              <SubmitButton className="btn danger small" pendingText="Menghapus…">Ya, hapus</SubmitButton>
            </form>
          </details>
        </details>
      </details>
    );
  };

  return (
    <>
      <p className="eyebrow">Resep &amp; HPP</p>
      <h2 className="big">Resep per menu</h2>
      <p className="help">
        Takaran per porsi dan HPP bahan, dihitung otomatis dari harga di <Link href="/hpp/bahan">Harga bahan</Link>.
        Kalau harga bahan diubah, HPP semua menu yang memakainya ikut berubah. Persentase = HPP dibagi harga jual;
        oranye kalau di atas {Math.round(HPP_BATAS * 100)}%.
      </p>
      {error && <p className="error">{error}</p>}

      <div className="panel row">
        <div><div className="muted small">Menu aktif</div><b>{menus.length}</b></div>
        <div><div className="muted small">Rata-rata HPP</div><b>{pctLabel(avg)}</b></div>
        <div><div className="muted small">HPP di atas {Math.round(HPP_BATAS * 100)}%</div><b>{high.length} menu</b></div>
        <span className="spacer" />
        <Link className="btn" href="/hpp/bahan">Harga bahan ({bahan.length})</Link>
        <a className="btn" href="#tambah-resep">+ Resep baru</a>
      </div>

      <datalist id="kategori-list">
        {kategoriList.map((k) => <option key={k} value={k} />)}
      </datalist>

      {groups.map((g) => (
        <section key={g}>
          <h3 style={{ marginTop: 18 }}>{g}</h3>
          <div className="group">{active.filter((r) => r.kategori === g).map(card)}</div>
        </section>
      ))}

      {inactive.length > 0 && (
        <section>
          <h3 style={{ marginTop: 18 }}>Tidak dijual lagi</h3>
          <div className="group">{inactive.map(card)}</div>
        </section>
      )}

      <form id="tambah-resep" action={saveResep} className="panel" style={{ marginTop: 18 }}>
        <h3>Tambah resep</h3>
        <div className="row">
          <label className="f" style={{ flex: "2 1 160px" }}>Nama menu<input name="name" required placeholder="Dirty Latte" /></label>
          <label className="f" style={{ flex: "1 1 90px" }}>Harga jual<input name="harga_jual" inputMode="numeric" placeholder="30000" /></label>
          <label className="f" style={{ flex: "1 1 110px" }}>Kategori<input name="kategori" list="kategori-list" placeholder="Kopi" /></label>
        </div>
        <div className="row">
          <label className="row small" style={{ gap: 6 }}><input type="checkbox" name="setengah_jadi" /> Bahan setengah jadi (mis. sirup, Mix Milk)</label>
          <label className="f" style={{ flex: "1 1 90px" }}>Hasil 1x bikin<input name="hasil" inputMode="decimal" placeholder="1000" /></label>
          <label className="f" style={{ flex: "1 1 70px" }}>Satuan hasil<input name="satuan_hasil" placeholder="ml" /></label>
        </div>
        <p className="help">Setelah dibuat, buka resepnya lalu tambahkan bahan satu per satu.</p>
        <SubmitButton className="btn" pendingText="Menambah…">Tambah resep</SubmitButton>
      </form>
    </>
  );
}
