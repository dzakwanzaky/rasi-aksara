import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/admin";
import { parseSeatMap } from "@/lib/kursi";
import { MejaBoard } from "./MejaBoard";

export const dynamic = "force-dynamic";

// Staff mark tables as taken or free; guests see the result live on /kursi (Zaky, 13 Des 2026).
export default async function MejaPage() {
  const supabase = await createClient();
  const [{ data, error }, admin] = await Promise.all([supabase.rpc("kursi_publik"), isAdmin(supabase)]);

  if (error) {
    return (
      <div className="start">
        <h2 className="big">Kursi belum siap</h2>
        <p className="help">Jalankan file <code>0025_kursi.sql</code> di Supabase (SQL Editor), lalu buka halaman ini lagi.</p>
        <p className="muted small">{error.message}</p>
      </div>
    );
  }

  return (
    <>
      <div className="bar">
        <div>
          <p className="eyebrow">Kursi kosong live</p>
          <h2 className="big" style={{ margin: 0 }}>Meja</h2>
        </div>
        <span className="spacer" />
        <Link href="/kursi" target="_blank" className="btn small">Lihat halaman tamu</Link>
        {admin && <Link href="/meja/atur" className="btn small">Atur denah</Link>}
      </div>
      <p className="help">Tap meja saat tamu duduk atau pergi. Tamu melihat denah ini di halaman publik, jadi usahakan selalu update.</p>
      <MejaBoard initial={parseSeatMap(data)} />
    </>
  );
}
