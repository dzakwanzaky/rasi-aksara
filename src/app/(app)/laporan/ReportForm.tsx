"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  DEFAULT_MODAL, MONEY_FIELDS, PECAHAN, SHIFTS, formatNumber, hasil, omsetLain, readJumlah,
  readRupiah, rupiah, selisih, totalPecahan, type MoneyKey, type Pecahan, type Report, type ShiftId,
} from "@/lib/laporan";

type Draft = Record<string, string>;
const TEXT_FIELDS = ["pengeluaran_note", "catatan"] as const;

const toDraft = (r?: Partial<Report>): Draft => ({
  ...Object.fromEntries(MONEY_FIELDS.map((f) => [f.key, formatNumber(r ? r[f.key] : f.key === "modal" ? DEFAULT_MODAL : null)])),
  ...Object.fromEntries(TEXT_FIELDS.map((k) => [k, r?.[k] ?? ""])),
  ...Object.fromEntries(PECAHAN.map((d) => [pKey(d.key), r?.tunai_pecahan?.[d.key]?.toString() ?? ""])),
});
// Drawer counts live in the draft as p_100000, p_50000, …
const pKey = (key: string) => `p_${key}`;
const isPecahan = (k: string) => k.startsWith("p_");
/** The counts as they stand in the boxes; boxes that are empty or not a number are left out. */
function pecahanOf(d: Draft): Pecahan {
  const out: Pecahan = {};
  for (const p of PECAHAN) {
    const n = readJumlah(d[pKey(p.key)] ?? "");
    if (n != null && !Number.isNaN(n)) out[p.key] = n;
  }
  return out;
}
// Until migration 0024 is run the column is missing; the total still saves without the breakdown.
let noPecahanColumn = false;
const isMoney = (k: string): k is MoneyKey => MONEY_FIELDS.some((f) => f.key === k);
const when = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

import { shortName, type NameBook } from "@/lib/names";

export function ReportForm(props: {
  date: string; initialShift: ShiftId; initialReports: Partial<Record<ShiftId, Report>>; me: string; readOnly: boolean; names: NameBook;
}) {
  const { date, me, readOnly } = props;
  const supabase = useMemo(() => createClient(), []);
  const [shift, setShift] = useState<ShiftId>(props.initialShift);
  const [saved, setSaved] = useState(props.initialReports);
  const [drafts, setDrafts] = useState<Partial<Record<ShiftId, Draft>>>(
    Object.fromEntries(SHIFTS.map((s) => [s.id, toDraft(props.initialReports[s.id])])),
  );
  const [saveState, setSaveState] = useState<"" | "saving" | "saved" | "error">("");
  const draft = drafts[shift] ?? toDraft();

  // Typing saves after a short pause. Only the boxes that changed are sent.
  const pending = useRef<Map<ShiftId, Record<string, unknown>>>(new Map());
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  async function flush() {
    const batch = [...pending.current.entries()];
    pending.current.clear();
    if (!batch.length) return;
    const { data: { session: auth } } = await supabase.auth.getSession();
    const stamp = { updated_by: auth?.user.id, updated_by_name: me, updated_at: new Date().toISOString() };
    const save = (s: ShiftId, fields: Record<string, unknown>) => {
      const row: Record<string, unknown> = { report_date: date, shift: s, ...fields, ...stamp };
      if (noPecahanColumn) delete row.tunai_pecahan;
      return supabase.from("daily_reports").upsert(row, { onConflict: "report_date,shift" }).select().single();
    };
    const results = await Promise.all(batch.map(async ([s, fields]) => {
      const res = await save(s, fields);
      if (res.error && !noPecahanColumn && "tunai_pecahan" in fields && /tunai_pecahan/.test(res.error.message)) {
        noPecahanColumn = true;
        return save(s, fields);
      }
      return res;
    }));
    if (results.some((r) => r.error)) {
      batch.forEach(([s, f]) => pending.current.set(s, { ...f, ...pending.current.get(s) }));
      setSaveState("error");
      timer.current = setTimeout(flush, 3000);
      return;
    }
    setSaved((prev) => ({ ...prev, ...Object.fromEntries(results.map((r) => [r.data.shift, r.data])) }));
    setSaveState(pending.current.size ? "saving" : "saved");
  }
  useEffect(() => () => { clearTimeout(timer.current); void flush(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function type(key: string, text: string) {
    setDrafts((prev) => ({ ...prev, [shift]: { ...(prev[shift] ?? toDraft()), [key]: text } }));
    let value: unknown = text;
    let extra: Record<string, unknown> = {};
    if (isPecahan(key)) {
      const n = readJumlah(text);
      if (Number.isNaN(n)) return;
      const counts = pecahanOf({ ...draft, [key]: text });
      // The drawer total is never typed: it is the sum of the counts.
      extra = { tunai_pecahan: Object.keys(counts).length ? counts : null, tunai_aktual: totalPecahan(counts) };
    } else if (isMoney(key)) {
      const n = readRupiah(text);
      if (Number.isNaN(n)) return; // not a number yet: keep it on screen, red, unsaved
      value = n;
    }
    // Pecahan boxes save as the whole breakdown + total, never as their own column.
    const fields = isPecahan(key) ? { ...pending.current.get(shift), ...extra } : { ...pending.current.get(shift), [key]: value };
    // A new report keeps the usual modal unless someone types another one.
    if (!saved[shift] && !("modal" in fields)) fields.modal = readRupiah(draft.modal) ?? DEFAULT_MODAL;
    pending.current.set(shift, fields);
    setSaveState("saving");
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 700);
  }
  function tidy(key: string) {
    const n = readRupiah(draft[key] ?? "");
    if (n != null && !Number.isNaN(n)) setDrafts((prev) => ({ ...prev, [shift]: { ...draft, [key]: formatNumber(n) } }));
  }

  function pick(id: ShiftId) {
    setShift(id);
    const url = new URL(window.location.href);
    url.searchParams.set("shift", id);
    window.history.replaceState(null, "", url);
  }

  // What the boxes say right now, for the sums below.
  const nums = Object.fromEntries(MONEY_FIELDS.map((f) => {
    const n = readRupiah(draft[f.key] ?? "");
    return [f.key, n == null || Number.isNaN(n) ? null : n];
  })) as Partial<Report>;
  const counts = pecahanOf(draft);
  const laci = totalPecahan(counts);
  // Reports from before 8 Des have a typed total and no counts: keep that total until someone counts.
  const lama = laci == null && !saved[shift]?.tunai_pecahan ? saved[shift]?.tunai_aktual ?? null : null;
  nums.tunai_aktual = laci ?? lama;
  const modal = nums.modal ?? DEFAULT_MODAL;
  const diff = selisih(nums);
  const out = hasil(nums);
  const lain = omsetLain(nums);
  const last = saved[shift];

  return (
    <div className="laporan">
      <div className="countbar">
        <div className="filters">
          {SHIFTS.map((s) => (
            <button key={s.id} className="chip" aria-pressed={s.id === shift} onClick={() => pick(s.id)}>
              {s.label} {saved[s.id] && <b>✓</b>}
            </button>
          ))}
        </div>
        <div className="row">
          <p className="progress-text muted">
            {last ? <>Terakhir diisi {last.updated_by_name === "sheet" ? "dari sheet" : shortName(props.names, last.updated_by_name) || "?"} · {when(last.updated_at)}</> : "Belum diisi"}
          </p>
          <span className="spacer" />
          <span className={`savestate ${saveState}`}>
            {saveState === "saving" ? "Menyimpan…" : saveState === "saved" ? "Tersimpan" : saveState === "error" ? "Gagal menyimpan, mencoba lagi" : ""}
          </span>
        </div>
      </div>

      {readOnly ? (
        <p className="note">Ini laporan hari yang sudah lewat, jadi hanya bisa dilihat dan tidak bisa diubah.</p>
      ) : (
        <p className="autosave-note">
          <b>✓ Tersimpan otomatis.</b> Isi angka dari Majoo, lalu hitung uang di laci per pecahan. Total, plus/minus dan hasil dihitung sendiri.
        </p>
      )}

      <fieldset className="ck-lock" disabled={readOnly}>
        <section className="ck-section">
          <h3>Angka shift ini</h3>
          <div className="lp-fields">
            {MONEY_FIELDS.filter((f) => f.key !== "tunai_aktual").map((f) => {
              const bad = Number.isNaN(readRupiah(draft[f.key] ?? ""));
              return (
                <label key={f.key} className="lp-field">
                  <span className="lp-label">
                    <b>{f.label}</b>
                    <span className="muted">{f.hint}</span>
                  </span>
                  <span className="lp-input">
                    <span className="muted">Rp</span>
                    <input
                      className={bad ? "bad" : undefined} inputMode="numeric" autoComplete="off" placeholder="0"
                      value={draft[f.key] ?? ""} onChange={(e) => type(f.key, e.target.value)} onBlur={() => tidy(f.key)}
                    />
                  </span>
                  {f.key === "pengeluaran" && (
                    <input
                      className="ck-input lp-note" autoComplete="off" placeholder="Untuk apa? (misal: es batu, galon)"
                      value={draft.pengeluaran_note ?? ""} onChange={(e) => type("pengeluaran_note", e.target.value)}
                    />
                  )}
                </label>
              );
            })}
          </div>
        </section>

        <section className="ck-section">
          <h3>Hitung uang di laci</h3>
          <p className="muted small lp-laci-help">Tulis <b>jumlah lembar / keping</b> tiap pecahan, termasuk modal. Kosongkan kalau tidak ada.</p>
          <div className="lp-laci">
            {PECAHAN.map((p) => {
              const k = pKey(p.key);
              const n = readJumlah(draft[k] ?? "");
              const bad = Number.isNaN(n);
              return (
                <label key={p.key} className="lp-laci-row">
                  <span className="lp-laci-nom"><b>{p.label}</b><small className={p.jenis}>{p.jenis === "kertas" ? "uang kertas" : "koin"}</small></span>
                  <span className="lp-laci-x">×</span>
                  <input
                    className={bad ? "bad" : undefined} inputMode="numeric" autoComplete="off" placeholder="0" aria-label={`Jumlah ${p.label} ${p.jenis}`}
                    value={draft[k] ?? ""} onChange={(e) => type(k, e.target.value)}
                  />
                  <span className="lp-laci-sub">{n && !bad ? formatNumber(p.nilai * n) : ""}</span>
                </label>
              );
            })}
          </div>
          <div className="lp-sum lp-laci-total">
            <div className="lp-sum-row">
              <span>Total uang di laci<small>Tunai aktual, termasuk modal</small></span>
              <b>{nums.tunai_aktual == null ? "–" : rupiah(nums.tunai_aktual)}</b>
            </div>
            <div className="lp-sum-row">
              <span>Setelah modal<small>Total − modal {rupiah(modal)}</small></span>
              <b>{nums.tunai_aktual == null ? "–" : rupiah(nums.tunai_aktual - modal)}</b>
            </div>
          </div>
          {lama != null && (
            <p className="muted small">Laporan ini diisi sebelum ada hitungan per pecahan (total diketik langsung).</p>
          )}
        </section>

        <section className="ck-section">
          <h3>Hasil hitungan</h3>
          <div className="lp-sum">
            <div className={`lp-sum-row ${diff == null ? "" : diff > 0 ? "plus" : diff < 0 ? "minus" : "pas"}`}>
              <span>{diff == null ? "Plus / minus" : diff > 0 ? "Plus" : diff < 0 ? "Minus" : "Pas"}<small>Tunai aktual − tunai sistem</small></span>
              <b>{diff == null ? "–" : rupiah(Math.abs(diff))}</b>
            </div>
            <div className="lp-sum-row">
              <span>Hasil<small>Tunai aktual − modal</small></span>
              <b>{out == null ? "–" : rupiah(out)}</b>
            </div>
            {/* Omset should equal tunai + TF, plus any other payment (ojol, voucher). Less than that means a typo. */}
            {lain != null && lain > 0 && (
              <div className="lp-sum-row">
                <span>Pembayaran lain<small>Omset yang bukan tunai atau TF (misal ojol)</small></span>
                <b>{rupiah(lain)}</b>
              </div>
            )}
            {lain != null && lain < 0 && (
              <div className="lp-sum-row minus">
                <span>Angka tidak cocok<small>Tunai sistem + TF sistem lebih besar dari omset. Cek lagi angka dari Majoo.</small></span>
                <b>{rupiah(-lain)}</b>
              </div>
            )}
          </div>
        </section>

        <section className="ck-section">
          <h3>Catatan</h3>
          <textarea
            className="ck-text" rows={3} placeholder={readOnly ? "Tidak ada catatan." : "Kenapa minus, uang titipan, kejadian lain…"}
            value={draft.catatan ?? ""} onChange={(e) => type("catatan", e.target.value)}
          />
        </section>
      </fieldset>
    </div>
  );
}
