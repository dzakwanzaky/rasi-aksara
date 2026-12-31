import { SubmitButton } from "@/components/SubmitButton";
import { dayLong, jadwalInfo, type ScheduleRow } from "@/lib/jadwal";
import { shortName, type NameBook } from "@/lib/names";
import { STATUS_LABEL, isOpen, type Swap } from "@/lib/tukar";
import { cancelSwap, decideSwap, requestSwap, respondSwap } from "./tukar-actions";

const label = (s: string) => jadwalInfo(s)?.label ?? s;

/** One line: "Sab, 2 Jan · Kevin (Pagi) ⇄ Putri (Malam)". */
export function SwapLine({ s, book }: { s: Swap; book: NameBook }) {
  return (
    <span>
      <b>{dayLong(s.work_date)}</b> · {shortName(book, s.from_user)} ({label(s.from_shift)}) ⇄ {shortName(book, s.to_user)} ({label(s.to_shift)})
      {s.alasan && <><br /><span className="muted small">Alasan: {s.alasan}</span></>}
    </span>
  );
}

/** Staff side, on Jadwal saya: ask for a swap, answer a teammate, follow your own requests. */
export function TukarStaff({ me, mine, staff, swaps, book, error }: {
  me: string; mine: ScheduleRow[]; staff: string[]; swaps: Swap[]; book: NameBook; error?: string;
}) {
  const forMe = swaps.filter((s) => s.to_user === me && s.status === "menunggu_teman");
  const own = swaps.filter((s) => s.from_user === me || (s.to_user === me && s.status !== "menunggu_teman"));
  return (
    <section className="ck-section">
      <h3>Tukar shift</h3>
      {error && <p className="error">{error}</p>}
      {forMe.map((s) => (
        <div key={s.id} className="panel">
          <p><b>{shortName(book, s.from_user)}</b> minta tukar shift denganmu:</p>
          <p><SwapLine s={s} book={book} /></p>
          <div className="row">
            <form action={respondSwap}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="ok" value="1" />
              <SubmitButton className="btn primary small">Setuju</SubmitButton></form>
            <form action={respondSwap}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="ok" value="0" />
              <SubmitButton className="btn small">Tolak</SubmitButton></form>
          </div>
        </div>
      ))}
      <details className="panel">
        <summary><b>Ajukan tukar shift</b> <span className="muted small">teman setuju, lalu owner menyetujui</span></summary>
        {mine.length === 0 ? <p className="muted small">Tidak ada jadwalmu yang bisa ditukar.</p> : (
          <form action={requestSwap} className="formgrid" style={{ marginTop: 10 }}>
            <label className="f">Tanggal
              <select name="date" required defaultValue="">
                <option value="" disabled>pilih tanggal…</option>
                {mine.map((r) => <option key={r.work_date} value={r.work_date}>{dayLong(r.work_date)} · {label(r.shift)}</option>)}
              </select>
            </label>
            <label className="f">Tukar dengan
              <select name="teman" required defaultValue="">
                <option value="" disabled>pilih teman…</option>
                {staff.filter((u) => u !== me).map((u) => <option key={u} value={u}>{shortName(book, u)}</option>)}
              </select>
            </label>
            <label className="f">Alasan
              <input name="alasan" maxLength={200} placeholder="mis. ada acara keluarga" />
            </label>
            <p className="muted small">Shift kalian berdua di tanggal itu ditukar. Absen baru ikut berubah setelah owner menyetujui.</p>
            <SubmitButton className="btn primary">Kirim permintaan</SubmitButton>
          </form>
        )}
      </details>
      {own.length > 0 && (
        <ul className="panel jd-week tk-list">
          {own.map((s) => (
            <li key={s.id}>
              <SwapLine s={s} book={book} />
              <span className={`flag ${s.status === "disetujui" ? "ok" : isOpen(s.status) ? "warn" : "bad"}`}>{STATUS_LABEL[s.status]}</span>
              {s.from_user === me && isOpen(s.status) && (
                <form action={cancelSwap}><input type="hidden" name="id" value={s.id} />
                  <SubmitButton className="btn small">Batalkan</SubmitButton></form>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Owner side: approve or reject. Approving exchanges both people's schedule cells. */
export function TukarAdmin({ swaps, book, back, error }: { swaps: Swap[]; book: NameBook; back: string; error?: string }) {
  const open = swaps.filter((s) => isOpen(s.status));
  if (!open.length && !error) return null;
  return (
    <section className="panel">
      <h2>Permintaan tukar shift</h2>
      {error && <p className="error">{error}</p>}
      {open.length === 0 && <p className="muted small">Tidak ada permintaan yang menunggu.</p>}
      <ul className="jd-week tk-list">
        {open.map((s) => (
          <li key={s.id}>
            <SwapLine s={s} book={book} />
            <span className={`flag ${s.status === "menunggu_owner" ? "ok" : "warn"}`}>
              {s.status === "menunggu_owner" ? `${shortName(book, s.to_user)} sudah setuju` : `${shortName(book, s.to_user)} belum menjawab`}
            </span>
            <div className="row">
              <form action={decideSwap}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="ok" value="1" />
                <input type="hidden" name="back" value={back} />
                <SubmitButton className="btn primary small">Setujui</SubmitButton></form>
              <form action={decideSwap}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="ok" value="0" />
                <input type="hidden" name="back" value={back} />
                <SubmitButton className="btn small">Tolak</SubmitButton></form>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
