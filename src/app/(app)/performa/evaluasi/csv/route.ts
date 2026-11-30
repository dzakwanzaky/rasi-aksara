import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/admin";
import { todayJakarta } from "@/lib/data";
import { COUNT_FROM, pct, summarize, type Row } from "@/lib/performa";
import { fullName, shortName } from "@/lib/names";
import { loadNames } from "@/lib/names-server";

// Checklist numbers per staff for one month (?bulan=2026-11), for the monthly staff evaluation reports
// (Zaky, 30 Nov 2026). Part 1: one row per staff. Part 2: one row per person per shift. Admin only.
export async function GET(req: Request) {
  const bulan = new URL(req.url).searchParams.get("bulan") ?? "";
  if (!/^\d{4}-\d{2}$/.test(bulan)) return new Response("bulan=YYYY-MM", { status: 400 });
  const supabase = await createClient();
  if (!(await isAdmin(supabase))) return new Response("Khusus admin", { status: 403 });

  const [y, m] = bulan.split("-").map(Number);
  const from = `${bulan}-01`;
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  const ckFrom = from < COUNT_FROM ? COUNT_FROM : from;
  const today = todayJakarta();
  const rows: Row[] = [];
  for (let page = 0; ; page++) {
    const { data, error } = await supabase.from("checklist_entries")
      .select("check_date, key, done, done_by, done_at")
      .gte("check_date", ckFrom).lte("check_date", last).eq("done", true)
      .order("check_date").order("key").range(page * 1000, page * 1000 + 999);
    if (error) return new Response(error.message, { status: 500 });
    rows.push(...((data ?? []) as Row[]));
    if (!data || data.length < 1000) break;
  }
  const hourNow = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
  const sum = summarize(rows, { from: ckFrom, to: last, today, hourNow });
  const book = await loadNames(supabase);

  const cell = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const out: unknown[][] = [
    ["RINGKASAN CHECKLIST PER STAFF"],
    ["NAMA LENGKAP", "PANGGILAN", "USERNAME", "HARI MENCENTANG", "ITEM", "POIN", "ITEM TELAT", "TEPAT WAKTU (%)",
      "RONDE DIIKUTI", "RONDE TERLEWAT", "RONDE SETENGAH", "SHIFT DINILAI", "SHIFT LULUS", "TARGET PRIBADI TERCAPAI",
      "POIN SENDIRI (SHIFT)", "POIN SHIFT TOTAL", "BAGI RATA", "PORSI (%)", "BAGI RATA (%)"],
  ];
  for (const s of [...sum.staff].sort((a, b) => fullName(book, a.name).localeCompare(fullName(book, b.name)))) {
    out.push([fullName(book, s.name), shortName(book, s.name), s.name, s.days.length, s.ticks, s.points, s.late,
      pct(s.ticks - s.late, s.ticks), s.rounds, s.missed, s.partial, s.shiftsJudged, s.shiftsPassed, s.ownPassed,
      s.share.own, s.share.total, Math.round(s.share.fair), pct(s.share.own, s.share.total), pct(s.share.fair, s.share.total)]);
  }
  out.push([], ["PER SHIFT"],
    ["TANGGAL", "SHIFT", "NAMA LENGKAP", "PANGGILAN", "POIN", "TARGET", "TARGET PRIBADI", "SHIFT LULUS", "ITEM SHIFT SELESAI", "ITEM SHIFT TOTAL", "RONDE KOSONG"]);
  for (const sh of sum.shifts) {
    for (const o of sh.own) {
      out.push([sh.date, sh.morning ? "Pagi" : "Malam", fullName(book, o.name), shortName(book, o.name), o.points, o.target,
        o.passed === null ? "Berjalan" : o.passed ? "Tercapai" : "Belum", sh.passed === null ? "Berjalan" : sh.passed ? "Lulus" : "Belum",
        sh.done, sh.total, sh.missedRounds.map((h) => `${h}.00`).join(" ")]);
    }
  }
  const csv = "﻿" + out.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="evaluasi-checklist-${bulan}.csv"`,
    },
  });
}
