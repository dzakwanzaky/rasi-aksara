// Clock in / clock out (Zaky, 25 Okt 2026). The database (migration 0015) checks the distance again and sets the
// times; these helpers are for showing things on the phone and for the admin rekap.

export type Shift = "pagi" | "malam";

export const SHIFTS: { id: Shift; label: string; hours: string }[] = [
  { id: "pagi", label: "Shift pagi", hours: "07.00–15.00" },
  { id: "malam", label: "Shift malam", hours: "14.30–22.30" },
];

export const shiftLabel = (s: string) => SHIFTS.find((x) => x.id === s)?.label ?? s;

// SOP presensi (Zaky, 31 Des 2026): clock in/out only around your own scheduled shift. A shift swap only works
// after the admin changes the schedule. The database (migration 0027) checks the same windows.
/** Clock in opens this many minutes before the shift starts and stays open until the shift ends (late is recorded). */
export const BUKA_SEBELUM = 30;
/** Clock out stays open this many minutes after the shift ends (Zaky 2 Jan 2027: loose, for photo sessions and
 * overtime). Malam can clock out after midnight, until 04.30. */
export const TUTUP_SESUDAH = 360;
const START_MIN: Record<Shift, number> = { pagi: 7 * 60, malam: 14 * 60 + 30 };
const END_MIN: Record<Shift, number> = { pagi: 15 * 60, malam: 22 * 60 + 30 };
const hhmm = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}.${String(min % 60).padStart(2, "0")}`;

/** When clock in and clock out are allowed for a shift, in minutes after midnight WIB, and as text. */
export function shiftWindow(s: Shift) {
  const inFrom = START_MIN[s] - BUKA_SEBELUM, inTo = END_MIN[s], outTo = END_MIN[s] + TUTUP_SESUDAH;
  return { inFrom, inTo, outTo, inText: `${hhmm(inFrom)}–${hhmm(inTo)}`, outText: `sampai ${hhmm(outTo)}${outTo >= 24 * 60 ? " (lewat tengah malam)" : ""}` };
}

/** Minutes after midnight WIB right now. */
export const nowMinJakarta = (d = new Date()) => {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .format(d).split(":").map(Number);
  return h * 60 + m;
};

/** Minutes from midnight WIB at the start of `workDate` until now (over 1440 after midnight). */
export const minSinceDayStart = (workDate: string, d = new Date()) =>
  Math.floor((d.getTime() - Date.parse(`${workDate}T00:00:00+07:00`)) / 60000);

/** Why a clock in / out is not allowed now, or null when it is. For "out", nowMin counts from the work date's midnight. */
export function windowProblem(kind: "in" | "out", s: Shift, nowMin: number): string | null {
  const w = shiftWindow(s);
  if (kind === "in") {
    if (nowMin < w.inFrom) return `Clock in ${shiftLabel(s).toLowerCase()} baru bisa mulai jam ${w.inText.split("–")[0]}.`;
    if (nowMin > w.inTo) return `Jam ${shiftLabel(s).toLowerCase()} sudah selesai. Clock in hanya bisa jam ${w.inText}.`;
    return null;
  }
  if (nowMin > w.outTo) return `Clock out ${shiftLabel(s).toLowerCase()} hanya bisa ${w.outText}. Minta admin mengisi jam keluarmu.`;
  return null;
}

/** The shift someone clocking in at this Jakarta hour most likely works. */
export const shiftForHour = (hour: number): Shift => (hour < 12 ? "pagi" : "malam");

export type AttendanceRow = {
  id: number;
  username: string;
  work_date: string;
  shift: string;
  clock_in: string;
  clock_out: string | null;
  in_dist_m: number | null;
  out_dist_m: number | null;
  koreksi: string | null;
  in_photo?: string | null;
  out_photo?: string | null;
};

/** Metres between two points on the earth. */
export function distanceM(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const r = (d: number) => (d * Math.PI) / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lng2 - lng1) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(a));
}

const valid = (lat: number, lng: number) => Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

/** Coordinates from a Google Maps link or from "lat, lng" typed by hand. A place link's pin (!3d…!4d…) wins over
 * the map's centre (@lat,lng). Short links (maps.app.goo.gl) must be opened first to get the long one. */
export function parseCoords(text: string): { lat: number; lng: number } | null {
  const t = decodeURIComponent(text.trim());
  const num = "(-?\\d{1,3}(?:\\.\\d+)?)";
  const patterns = [
    new RegExp(`!3d${num}!4d${num}`),
    new RegExp(`[?&](?:q|query|ll|destination|center)=${num},\\s*${num}`),
    new RegExp(`@${num},${num}`),
    new RegExp(`^${num}\\s*[,;\\s]\\s*${num}$`),
  ];
  for (const p of patterns) {
    const m = t.match(p);
    if (m) {
      const lat = Number(m[1]), lng = Number(m[2]);
      if (valid(lat, lng)) return { lat, lng };
    }
  }
  return null;
}

export const clock = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" }) : "";

/** Minutes worked, or null while still clocked in. */
export const minutesWorked = (r: Pick<AttendanceRow, "clock_in" | "clock_out">) =>
  r.clock_out ? Math.max(0, Math.round((Date.parse(r.clock_out) - Date.parse(r.clock_in)) / 60000)) : null;

export const durationLabel = (min: number | null) =>
  min == null ? "" : `${Math.floor(min / 60)} j ${String(min % 60).padStart(2, "0")} m`;

export type StaffSummary = { username: string; days: number; minutes: number; open: number };

/** Per staff over a period: days worked, total time of finished clock-outs, and clock-ins never closed. */
export function summarize(rows: AttendanceRow[], today: string): StaffSummary[] {
  const by = new Map<string, { days: Set<string>; minutes: number; open: number }>();
  for (const r of rows) {
    const s = by.get(r.username) ?? { days: new Set<string>(), minutes: 0, open: 0 };
    s.days.add(r.work_date);
    const m = minutesWorked(r);
    if (m != null) s.minutes += m;
    else if (r.work_date < today) s.open += 1;
    by.set(r.username, s);
  }
  return [...by].map(([username, s]) => ({ username, days: s.days.size, minutes: s.minutes, open: s.open }))
    .sort((a, b) => b.minutes - a.minutes || a.username.localeCompare(b.username));
}

/** "HH:MM" (or "HH.MM") on a Jakarta date → ISO time, for an admin filling in a forgotten clock out. */
export function jakartaTime(date: string, hhmm: string): string | null {
  const m = hhmm.trim().match(/^(\d{1,2})[.:](\d{2})$/);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return new Date(`${date}T${m[1].padStart(2, "0")}:${m[2]}:00+07:00`).toISOString();
}

/** What to tell staff when the browser could not give a location. */
export function geoErrorText(code: number): string {
  if (code === 1)
    return "Izin lokasi ditolak. Buka pengaturan browser (ikon gembok/ⓘ di samping alamat web) → Izin → Lokasi → Izinkan, lalu coba lagi. Di iPhone: Pengaturan → Privasi → Layanan Lokasi → Situs Web Safari → Saat Digunakan.";
  if (code === 3) return "Lokasi terlalu lama terbaca. Pastikan GPS/Lokasi HP menyala, lalu coba lagi.";
  return "Lokasi HP tidak terbaca. Pastikan GPS/Lokasi HP menyala, lalu coba lagi.";
}
