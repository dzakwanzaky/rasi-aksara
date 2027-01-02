import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { todayJakarta } from "@/lib/data";
import { dateLabel } from "@/lib/types";
import { isAdmin } from "@/lib/admin";
import { SHIFTS, clock, durationLabel, minSinceDayStart, minutesWorked, shiftForHour, shiftWindow, windowProblem, type AttendanceRow } from "@/lib/absen";
import { planFor, planProblem } from "@/lib/absen-plan";
import { BONUS_MAKS_TELAT, SOP_MULAI, SP1_TELAT_BERAT, TELAT_BERAT, TELAT_TOLERANSI, presensi } from "@/lib/evaluasi";
import { addDays, type ScheduleRow } from "@/lib/jadwal";
import { AbsenFlow } from "./AbsenFlow";
import { accountLabel } from "@/lib/staff";
import { jadwalInfo } from "@/lib/jadwal";
import { shortName } from "@/lib/names";
import { loadNames } from "@/lib/names-server";

const hourJakarta = () =>
  Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", hourCycle: "h23" }).format(new Date()));

export default async function Absen() {
  const today = todayJakarta();
  const supabase = await createClient();
  const [{ data: { user } }, admin, { data: rows, error }, { data: place }] = await Promise.all([
    supabase.auth.getUser(),
    isAdmin(supabase),
    supabase.from("attendance").select("id, user_id, username, work_date, shift, clock_in, clock_out, in_dist_m, out_dist_m, koreksi")
      .eq("work_date", today).order("clock_in"),
    supabase.from("attendance_settings").select("lat, lng, radius_m").eq("id", 1).maybeSingle(),
  ]);

  if (error) {
    return (
      <div className="start">
        <h2 className="big">Absen belum siap</h2>
        <p className="help">
          Tabel absensi belum ada di database. Jalankan file <code>0015_absensi.sql</code> di Supabase (SQL Editor), lalu buka
          halaman ini lagi.
        </p>
        <p className="muted small">{error.message}</p>
      </div>
    );
  }

  const list = (rows ?? []) as (AttendanceRow & { user_id: string })[];
  const mine = list.filter((r) => r.user_id === user?.id);
  // Last night's malam still open after midnight (clock out allowed until 04.30) also shows the Clock out button.
  const { data: lastNight } = await supabase.from("attendance").select("id, username, work_date, shift, clock_in, clock_out, in_dist_m, out_dist_m, koreksi")
    .eq("user_id", user?.id ?? "").eq("work_date", addDays(today, -1)).eq("shift", "malam").is("clock_out", null).limit(1);
  const lateOpen = (lastNight ?? []).find((r) => !windowProblem("out", "malam", minSinceDayStart(r.work_date as string))) as AttendanceRow | undefined;
  const open = mine.find((r) => !r.clock_out) ?? lateOpen ?? null;
  // Today's shift from the schedule (0018). Clock in/out follows it (SOP presensi, 31 Des 2026).
  const me = accountLabel(user?.email);
  const plan = await planFor(supabase, me, today);
  const planned = jadwalInfo(plan.kind === "jadwal" ? plan.shift : plan.kind === "libur" ? "libur" : undefined);
  const book = await loadNames(supabase);

  // My month so far, by the SOP (from 2 Jan 2027).
  const monthFrom = today.slice(0, 8) + "01";
  const sopFrom = monthFrom < SOP_MULAI ? SOP_MULAI : monthFrom;
  const [{ data: myAtt }, { data: mySched }] = today >= SOP_MULAI ? await Promise.all([
    supabase.from("attendance").select("id, username, work_date, shift, clock_in, clock_out, in_dist_m, out_dist_m, koreksi")
      .eq("username", me).gte("work_date", monthFrom).lte("work_date", today),
    supabase.from("shift_schedule").select("work_date, name, username, shift").eq("username", me).gte("work_date", monthFrom).lte("work_date", today),
  ]) : [{ data: null }, { data: null }];
  const { data: openDays } = today >= SOP_MULAI
    ? await supabase.from("attendance").select("work_date").gte("work_date", monthFrom).lte("work_date", today).limit(5000)
    : { data: null };
  // presensi() treats a day nobody clocked in as closed; add a stand-in row for each day someone did.
  const dayMarks = [...new Set((openDays ?? []).map((d) => d.work_date as string))]
    .map((d, i) => ({ id: -1 - i, username: "\u0000", work_date: d, shift: "pagi", clock_in: `${d}T00:00:00+07:00`, clock_out: `${d}T00:01:00+07:00`, in_dist_m: null, out_dist_m: null, koreksi: null }));
  const myMonth = myAtt ? presensi((mySched ?? []) as ScheduleRow[], [...(myAtt as AttendanceRow[]), ...dayMarks], sopFrom, today, today).people.get(me) : undefined;

  return (
    <>
      <div className="bar">
        <div>
          <p className="eyebrow">Absen</p>
          <h2 className="big">Hari ini</h2>
          <p className="muted">{dateLabel(today)}</p>
        </div>
        <span className="spacer" />
        {admin && <Link className="btn small" href="/absen/rekap">Rekap absensi</Link>}
      </div>

      {planned && (
        <p className={`panel jd-group ${planned.id}`}>
          Jadwalmu hari ini: <b>{planned.label}</b>{planned.hours && ` · ${planned.hours}`}{" "}
          <Link href="/jadwal" className="muted small">lihat jadwal</Link>
          {plan.kind === "jadwal" && (
            <><br /><span className="muted small">Clock in bisa jam {shiftWindow(plan.shift).inText}, clock out {shiftWindow(plan.shift).outText}.</span></>
          )}
        </p>
      )}

      {myMonth && (
        <div className="panel ab-sop">
          <p className="eyebrow">Presensimu bulan ini</p>
          <div className="perf-nums">
            <span className={myMonth.lateSop.length > BONUS_MAKS_TELAT ? "bad" : myMonth.lateSop.length ? "warn" : ""}>
              <b>{myMonth.lateSop.length}</b> telat &gt;{TELAT_TOLERANSI} mnt (maks {BONUS_MAKS_TELAT} agar dapat bonus)
            </span>
            <span className={myMonth.lateHeavy.length >= SP1_TELAT_BERAT ? "bad" : myMonth.lateHeavy.length ? "warn" : ""}>
              <b>{myMonth.lateHeavy.length}</b> telat &gt;{TELAT_BERAT} mnt ({SP1_TELAT_BERAT}× = SP 1)
            </span>
            <span className={myMonth.alpha.length ? "bad" : ""}><b>{myMonth.alpha.length}</b> alpha</span>
          </div>
        </div>
      )}

      <AbsenFlow
        place={place ? { lat: place.lat as number, lng: place.lng as number, radius: place.radius_m as number } : null}
        open={open ? { shift: open.shift, clockIn: clock(open.clock_in) } : null}
        doneToday={mine.filter((r) => r.clock_out).map((r) => `${clock(r.clock_in)}–${clock(r.clock_out)}`)}
        defaultShift={plan.kind === "jadwal" ? plan.shift : shiftForHour(hourJakarta())}
        fixedShift={plan.kind === "jadwal" ? plan.shift : null}
        blocked={planProblem(plan, shortName(book, me))}
        admin={admin}
      />

      <section className="ck-section">
        <h3>Yang absen hari ini</h3>
        {list.length === 0 && <p className="muted">Belum ada yang clock in hari ini.</p>}
        {SHIFTS.map((s) => {
          const inShift = list.filter((r) => r.shift === s.id);
          if (!inShift.length) return null;
          return (
            <div key={s.id} className="panel ab-shift">
              <p className="eyebrow">{s.label} · {s.hours}</p>
              <ul className="ab-people">
                {inShift.map((r) => (
                  <li key={r.id}>
                    <b>{shortName(book, r.username)}</b>
                    <span className="ab-times">
                      {clock(r.clock_in)} – {r.clock_out ? clock(r.clock_out) : <span className="flag warn">masih bekerja</span>}
                    </span>
                    {r.clock_out && <span className="muted small">{durationLabel(minutesWorked(r))}</span>}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </section>
    </>
  );
}
