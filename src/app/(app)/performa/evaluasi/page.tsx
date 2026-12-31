import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/admin";
import { todayJakarta } from "@/lib/data";
import { COUNT_FROM, OWN_SHARE, pct, summarize, type Row, type StaffStat } from "@/lib/performa";
import { BONUS_MAKS_TELAT, SOP_MULAI, SP1_TELAT_BERAT, TELAT_BERAT, TELAT_TOLERANSI, presensi, sanksi, type Presensi } from "@/lib/evaluasi";
import { monthLabel, type ScheduleRow } from "@/lib/jadwal";
import type { AttendanceRow } from "@/lib/absen";
import { fullName, shortName, type NameBook } from "@/lib/names";
import { loadNames } from "@/lib/names-server";
import { PrintButton } from "./PrintButton";

export const dynamic = "force-dynamic";

const short = (d: string) => `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`;
const dates = (list: string[]) => list.map(short).join(", ");
const jam = (min: number) => `${Math.floor(min / 60)} j ${String(min % 60).padStart(2, "0")} m`;
const addMonth = (month: string, n: number) => {
  const d = new Date(month + "-01T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
};

function hourNowJakarta() {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
}

type Person = { username: string; p?: Presensi; c?: StaffStat };

export default async function Evaluasi({ searchParams }: { searchParams: Promise<{ bulan?: string }> }) {
  const q = await searchParams;
  const supabase = await createClient();
  if (!(await isAdmin(supabase))) {
    return <section className="panel"><h2>Evaluasi staff</h2><p className="muted">Halaman ini hanya untuk pemilik/admin.</p></section>;
  }
  const today = todayJakarta();
  const thisMonth = today.slice(0, 7);
  const bulan = /^\d{4}-\d{2}$/.test(q.bulan ?? "") && q.bulan! <= thisMonth ? q.bulan! : thisMonth;
  const from = `${bulan}-01`;
  const last = new Date(Date.parse(`${addMonth(bulan, 1)}-01T00:00:00Z`) - 86400000).toISOString().slice(0, 10);

  const cols = "id, username, work_date, shift, clock_in, clock_out, in_dist_m, out_dist_m, koreksi";
  const [{ data: att, error: attErr }, { data: sched }] = await Promise.all([
    supabase.from("attendance").select(cols).gte("work_date", from).lte("work_date", last).limit(5000),
    supabase.from("shift_schedule").select("work_date, name, username, shift").gte("work_date", from).lte("work_date", last).limit(5000),
  ]);
  const rows: Row[] = [];
  const ckFrom = from < COUNT_FROM ? COUNT_FROM : from;
  for (let page = 0; ; page++) {
    const { data, error } = await supabase.from("checklist_entries")
      .select("check_date, key, done, done_by, done_at")
      .gte("check_date", ckFrom).lte("check_date", last).eq("done", true)
      .order("check_date").order("key").range(page * 1000, page * 1000 + 999);
    if (error) break;
    rows.push(...((data ?? []) as Row[]));
    if (!data || data.length < 1000) break;
  }
  const book = await loadNames(supabase);
  const { people: pres, closed } = presensi((sched ?? []) as ScheduleRow[], (att ?? []) as AttendanceRow[], from, last, today);
  const ck = summarize(rows, { from: ckFrom, to: last, today, hourNow: hourNowJakarta() });

  // Everyone with a schedule or a clock in, plus checklist tickers who have a staff profile.
  const names = new Set<string>([...pres.keys(), ...ck.staff.map((s) => s.name).filter((n) => book[n])]);
  const list: Person[] = [...names]
    .map((u) => ({ username: u, p: pres.get(u), c: ck.staff.find((s) => s.name === u) }))
    .filter((x) => (x.p && (x.p.scheduled || x.p.present)) || x.c)
    .sort((a, b) => fullName(book, a.username).localeCompare(fullName(book, b.username)));

  const sop = last >= SOP_MULAI;

  return (
    <div className="eval">
      <p className="noprint"><Link href="/performa" className="muted">‹ Performa</Link></p>
      <p className="eyebrow">Evaluasi staff · presensi &amp; checklist</p>
      <div className="daynav">
        <Link className="btn small noprint" href={`/performa/evaluasi?bulan=${addMonth(bulan, -1)}`} aria-label="Bulan sebelumnya">‹</Link>
        <h2 className="big">{monthLabel(bulan)}</h2>
        {bulan < thisMonth
          ? <Link className="btn small noprint" href={`/performa/evaluasi?bulan=${addMonth(bulan, 1)}`} aria-label="Bulan berikutnya">›</Link>
          : <span />}
      </div>
      <p className="row noprint" style={{ gap: 8, flexWrap: "wrap" }}>
        <PrintButton />
        <a className="btn small" href={`/absen/rekap/csv?bulan=${bulan}`} download>Unduh rekap absen (Excel)</a>
      </p>
      {attErr && <p className="error">Data absen belum bisa dibaca: {attErr.message}</p>}
      {bulan === thisMonth && <p className="muted small">Bulan berjalan: dihitung sampai hari ini.</p>}
      {closed.length > 0 && <p className="muted small">Tidak ada yang absen (dianggap tutup, tidak dihitung): {dates(closed)}.</p>}
      {ckFrom > from && <p className="muted small">Checklist dihitung mulai {short(ckFrom)}.</p>}

      <h3 className="perf-h">Ringkasan</h3>
      <div className="tbl">
        <table>
          <thead>
            <tr><th>Staff</th><th>Hadir</th><th>Telat</th><th>Tidak absen</th>{sop && <><th>Alpha</th><th>Telat &gt;{TELAT_BERAT}m</th><th>SP 1</th><th>Bonus (presensi)</th></>}<th>Target pribadi</th><th>Checklist tepat waktu</th></tr>
          </thead>
          <tbody>
            {list.map(({ username, p, c }) => (
              <tr key={username}>
                <td>{shortName(book, username)}</td>
                <td className="n">{p ? `${p.present}/${p.scheduled}` : "–"}</td>
                <td className={`n${p && p.late.length ? " warn" : ""}`}>{p ? `${p.late.length}×` : "–"}</td>
                <td className={`n${p && p.absent.length ? " bad" : ""}`}>{p ? p.absent.length : "–"}</td>
                {sop && (() => {
                  const k = p && sanksi(p);
                  return <>
                    <td className={`n${p && p.alpha.length ? " bad" : ""}`}>{p ? p.alpha.length : "–"}</td>
                    <td className={`n${p && p.lateHeavy.length ? " warn" : ""}`}>{p ? `${p.lateHeavy.length}×` : "–"}</td>
                    <td className={k?.sp1 ? "bad" : ""}>{k ? (k.sp1 ? "Ya" : "–") : "–"}</td>
                    <td className={k && !k.bonusOk ? "bad" : ""}>{k ? (k.bonusOk ? "Lolos" : "Tidak") : "–"}</td>
                  </>;
                })()}
                <td className={`n${c && c.ownPassed < c.shiftsJudged ? " warn" : ""}`}>{c ? `${pct(c.ownPassed, c.shiftsJudged)}%` : "–"}</td>
                <td className="n">{c ? `${pct(c.ticks - c.late, c.ticks)}%` : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 className="perf-h">Per staff</h3>
      <ul className="perf-list eval-list">
        {list.map((x) => <StaffCard key={x.username} x={x} book={book} />)}
      </ul>

      <details className="perf-how" open>
        <summary>Cara menghitung</summary>
        <ul>
          <li><b>Hadir</b>: hari clock in dibanding hari jadwal masuk (pagi/malam). Hari tanpa absen dari siapa pun dianggap tutup.</li>
          <li><b>Telat</b>: clock in lebih dari {TELAT_TOLERANSI} menit setelah jam mulai shift (pagi 07.00, malam 14.30). <b>Pulang cepat</b>: clock out lebih dari {TELAT_TOLERANSI} menit sebelum jam selesai (15.00 / 22.30).</li>
          <li><b>Tidak absen</b>: dijadwalkan masuk tapi tidak clock in (bisa juga lupa absen).</li>
          <li><b>SOP presensi (mulai 2 Jan 2027)</b>: <b>Alpha</b> = hari jadwal masuk tanpa clock in atau tanpa clock out (jam keluar yang diisi admin di Rekap tidak dihitung alpha). Telat &gt;{TELAT_BERAT} menit {SP1_TELAT_BERAT}× sebulan = <b>SP 1</b>. Telat &gt;{TELAT_TOLERANSI} menit lebih dari {BONUS_MAKS_TELAT}× sebulan, atau alpha, = <b>tidak dapat bonus</b> (kolom Bonus hanya menilai syarat presensi, syarat checklist dinilai terpisah).</li>
          <li><b>Target pribadi</b>: shift yang poin checklist pribadinya minimal {Math.round(OWN_SHARE * 100)}% dari bagi rata. <b>Porsi shift</b>: bagian poin shift yang dia kerjakan dibanding bagi rata.</li>
          <li><b>Checklist tepat waktu</b>: item dicentang sebelum batas jamnya (lihat Performa).</li>
        </ul>
      </details>
    </div>
  );
}

function StaffCard({ x: { username, p, c }, book }: { x: Person; book: NameBook }) {
  const notes: { text: string; bad?: boolean; good?: boolean }[] = [];
  if (p) {
    if (p.absent.length) notes.push({ text: `Tidak absen ${p.absent.length}× (${dates(p.absent)})`, bad: true });
    if (p.late.length) notes.push({ text: `Telat ${p.late.length}×, total ${p.lateMinutes} menit (${p.late.map((l) => `${short(l.date)} +${l.minutes}m`).join(", ")})`, bad: p.late.length >= 3 });
    if (p.early.length) notes.push({ text: `Pulang cepat ${p.early.length}× (${p.early.map((l) => `${short(l.date)} −${l.minutes}m`).join(", ")})` });
    if (p.forgotOut.length) notes.push({ text: `Lupa clock out ${p.forgotOut.length}× (${dates(p.forgotOut)})` });
    if (p.otherShift.length) notes.push({ text: `Masuk beda shift dari jadwal ${p.otherShift.length}× (${dates(p.otherShift)})` });
    if (p.onDayOff.length) notes.push({ text: `Masuk di hari libur ${p.onDayOff.length}× (${dates(p.onDayOff)})` });
    if (p.scheduled && !p.absent.length && !p.late.length) notes.push({ text: "Selalu hadir dan tepat waktu", good: true });
    const k = sanksi(p);
    if (p.alpha.length) notes.push({ text: `Alpha ${p.alpha.length}× (${dates(p.alpha)})`, bad: true });
    if (p.lateHeavy.length) notes.push({ text: `Telat >${TELAT_BERAT} menit ${p.lateHeavy.length}× dari ${SP1_TELAT_BERAT}× batas SP 1 (${p.lateHeavy.map((l) => `${short(l.date)} +${l.minutes}m`).join(", ")})`, bad: k.sp1 });
    if (k.sp1) notes.push({ text: "Kena SP 1 (telat berat 5× sebulan)", bad: true });
    if (p.lateSop.length || p.alpha.length) notes.push({ text: k.bonusOk ? "Syarat presensi bonus: lolos" : `Tidak dapat bonus bulan ini: ${k.reasons.join(", ")}`, bad: !k.bonusOk });
  }
  if (c) {
    const sh = c.share;
    if (sh.total && sh.own < sh.fair * 0.6) notes.push({ text: `Porsi checklist rendah: ${pct(sh.own, sh.total)}% vs bagi rata ${pct(sh.fair, sh.total)}%`, bad: true });
    else if (sh.total && sh.own > sh.fair * 1.3) notes.push({ text: `Porsi checklist tinggi: ${pct(sh.own, sh.total)}% vs bagi rata ${pct(sh.fair, sh.total)}%`, good: true });
    if (c.shiftsJudged && c.ownPassed / c.shiftsJudged < 0.5) notes.push({ text: `Target pribadi checklist baru tercapai ${c.ownPassed} dari ${c.shiftsJudged} shift`, bad: true });
  } else if (p?.present) notes.push({ text: "Tidak mencentang checklist sama sekali bulan ini", bad: true });

  return (
    <li className="perf-card eval-card">
      <div className="card-head">
        <b className="perf-name">{fullName(book, username)}</b>
        {c && <Link className="muted small noprint" href={`/performa?p=bulan&staf=${encodeURIComponent(username)}`}>detail ›</Link>}
      </div>
      <p className="eyebrow">Presensi</p>
      {p ? (
        <div className="perf-nums">
          <span><b>{p.present}/{p.scheduled}</b> hadir / jadwal</span>
          <span className={p.late.length ? "warn" : ""}><b>{p.late.length}</b> telat · {p.lateMinutes} mnt</span>
          <span className={p.absent.length ? "bad" : ""}><b>{p.absent.length}</b> tidak absen</span>
          <span className={p.early.length ? "warn" : ""}><b>{p.early.length}</b> pulang cepat</span>
          <span className={p.forgotOut.length ? "warn" : ""}><b>{p.forgotOut.length}</b> lupa clock out</span>
          <span><b>{jam(p.worked)}</b> total jam</span>
        </div>
      ) : <p className="muted small">Tidak ada jadwal atau absen.</p>}
      <p className="eyebrow">Checklist</p>
      {c ? (
        <div className="perf-nums">
          <span><b>{c.points}</b> poin · {c.ticks} item</span>
          <span className={c.late ? "warn" : ""}><b>{pct(c.ticks - c.late, c.ticks)}%</b> tepat waktu</span>
          <span className={c.ownPassed < c.shiftsJudged ? "bad" : ""}><b>{c.ownPassed}/{c.shiftsJudged}</b> target pribadi</span>
          <span className={c.shiftsPassed < c.shiftsJudged ? "warn" : ""}><b>{c.shiftsPassed}/{c.shiftsJudged}</b> shift lulus</span>
          <span><b>{c.share.total ? `${pct(c.share.own, c.share.total)}%` : "–"}</b> porsi shift{c.share.total ? ` (rata ${pct(c.share.fair, c.share.total)}%)` : ""}</span>
          <span className={c.missed ? "warn" : ""}><b>{c.missed}</b> ronde terlewat</span>
        </div>
      ) : <p className="muted small">Tidak ada centangan.</p>}
      {notes.length > 0 && (
        <ul className="eval-notes">
          {notes.map((n) => <li key={n.text} className={n.bad ? "bad" : n.good ? "good" : ""}>{n.text}</li>)}
        </ul>
      )}
    </li>
  );
}
