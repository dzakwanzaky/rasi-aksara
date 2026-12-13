"use client";

import { useEffect, useState } from "react";
import { Legend, SeatMapView } from "@/components/SeatMapView";
import { agoText, clockText, isStale, totals, type SeatMap } from "@/lib/kursi";

const POLL_MS = 20_000;

/** Refreshes the map every 20 seconds while the page is on screen, and right away when the guest comes back to it. */
export function KursiLive({ initial }: { initial: SeatMap }) {
  const [map, setMap] = useState(initial);
  const [, tick] = useState(0);

  useEffect(() => {
    let stop = false;
    async function load() {
      if (document.visibilityState !== "visible") return;
      try {
        const r = await fetch("/api/kursi", { cache: "no-store" });
        if (r.ok && !stop) setMap(await r.json());
      } catch {}
      tick((n) => n + 1);
    }
    const id = window.setInterval(load, POLL_MS);
    const onVis = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVis);
    return () => { stop = true; clearInterval(id); document.removeEventListener("visibilitychange", onVis); };
  }, []);

  const s = totals(map.tables);
  const stale = isStale(map.updated_at);

  if (!map.open) {
    return (
      <section className="kp-closed panel">
        <p className="kp-big">Sedang tutup</p>
        <p className="muted">Sampai jumpa di jam buka berikutnya.</p>
      </section>
    );
  }

  return (
    <>
      <section className="kp-sum">
        <div className={`kp-num ${s.free === 0 ? "full" : ""}`}>
          <b>{s.free}</b>
          <span>dari {s.seats} kursi kosong</span>
        </div>
        <div className="kp-num small">
          <b>{s.freeTables}</b>
          <span>dari {s.tables} meja kosong</span>
        </div>
      </section>
      <p className={`kp-upd ${stale ? "stale" : ""}`}>
        <span className="dot" aria-hidden="true" />
        Diupdate staff {agoText(map.updated_at)}{map.updated_at && ` (${clockText(map.updated_at)} WIB)`}
      </p>
      {stale && <p className="note small">Info ini belum diupdate lebih dari 2 jam, jadi mungkin sudah berubah.</p>}
      <Legend />
      <SeatMapView map={map} />
      <p className="muted small kp-foot">Halaman ini memperbarui sendiri tiap 20 detik. Kursi tidak bisa dipesan dari sini.</p>
    </>
  );
}
