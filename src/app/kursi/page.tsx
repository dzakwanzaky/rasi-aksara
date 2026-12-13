import type { Metadata } from "next";
import { loadPublicMap } from "@/lib/kursi-server";
import { KursiLive } from "./KursiLive";

// Public page for guests (no login): live seat availability, like a cinema seat map (Zaky, 13 Des 2026).
// Link it from the Instagram bio / Google Maps. Shows only table names, seat counts and the update time.
export const revalidate = 10;

export const metadata: Metadata = {
  title: "Kursi kosong sekarang · Rasi Aksara",
  description: "Cek meja dan kursi yang masih kosong di Rasi Aksara, diupdate langsung oleh staff.",
  openGraph: { title: "Kursi kosong sekarang · Rasi Aksara", description: "Cek meja yang masih kosong sebelum datang." },
};

export default async function KursiPage() {
  const res = await loadPublicMap();
  return (
    <main className="wrap kursi-pub">
      <header className="kp-head">
        <p className="eyebrow">Rasi Aksara</p>
        <h1>Kursi kosong sekarang</h1>
      </header>
      {"error" in res ? (
        <p className="empty">Info kursi belum tersedia. Coba lagi sebentar lagi ya.</p>
      ) : (
        <KursiLive initial={res.map} />
      )}
    </main>
  );
}
