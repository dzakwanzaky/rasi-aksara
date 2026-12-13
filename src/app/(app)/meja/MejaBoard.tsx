"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Legend, SeatMapView } from "@/components/SeatMapView";
import { Spinner } from "@/components/SubmitButton";
import { agoText, totals, type SeatMap, type SeatTable } from "@/lib/kursi";
import { kosongkanSemua, loadMap, setBuka, setTerisi } from "./actions";

const POLL_MS = 15_000;

export function MejaBoard({ initial }: { initial: SeatMap }) {
  const [map, setMap] = useState(initial);
  const [openId, setOpenId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [, tick] = useState(0);
  // Last local change: a poll that started before it must not undo it on screen.
  const lastChange = useRef(0);

  useEffect(() => {
    async function poll() {
      if (document.visibilityState !== "visible") return;
      const startedAt = Date.now();
      const r = await loadMap().catch(() => null);
      if (r?.ok && startedAt > lastChange.current) setMap(r.map);
      tick((n) => n + 1);
    }
    const id = window.setInterval(poll, POLL_MS);
    const onVis = () => document.visibilityState === "visible" && poll();
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", onVis); };
  }, []);

  function apply(local: (m: SeatMap) => SeatMap, save: () => Promise<{ ok: true; map: SeatMap } | { ok: false; error: string }>) {
    const before = map;
    lastChange.current = Date.now();
    setMap(local(map));
    setError(null);
    start(async () => {
      const r = await save().catch(() => ({ ok: false as const, error: "Koneksi terputus. Coba lagi." }));
      lastChange.current = Date.now();
      if (r.ok) setMap(r.map);
      else { setMap(before); setError(r.error); }
    });
  }

  function setOcc(t: SeatTable, n: number) {
    const v = Math.max(0, Math.min(t.seats, n));
    apply(
      (m) => ({ ...m, updated_at: new Date().toISOString(), tables: m.tables.map((x) => (x.id === t.id ? { ...x, occupied: v } : x)) }),
      () => setTerisi(t.id, v),
    );
  }

  const table = map.tables.find((t) => t.id === openId) ?? null;
  const s = totals(map.tables);

  return (
    <>
      <div className="mj-top panel">
        <div>
          <p className="mj-sum"><b>{s.free}</b> kursi kosong <span className="muted">dari {s.seats} · {s.freeTables} meja kosong</span></p>
          <p className="muted small">Update terakhir {agoText(map.updated_at)}{pending && <> · <Spinner />menyimpan…</>}</p>
        </div>
        <div className="row">
          <button
            type="button"
            className={`btn small ${map.open ? "" : "primary"}`}
            onClick={() => {
              const next = !map.open;
              if (!next && !confirm("Tandai kafe TUTUP? Semua meja dikosongkan dan tamu melihat 'Sedang tutup'.")) return;
              apply((m) => ({ ...m, open: next, tables: next ? m.tables : m.tables.map((x) => ({ ...x, occupied: 0 })) }), () => setBuka(next));
            }}
          >
            {map.open ? "Tandai tutup" : "Tandai buka"}
          </button>
          {map.open && (
            <button
              type="button"
              className="btn small"
              onClick={() => confirm("Kosongkan semua meja?") && apply((m) => ({ ...m, tables: m.tables.map((x) => ({ ...x, occupied: 0 })) }), kosongkanSemua)}
            >
              Kosongkan semua
            </button>
          )}
        </div>
      </div>
      {error && <p className="error">{error}</p>}
      {!map.open ? (
        <p className="note">Kafe ditandai <b>tutup</b>. Tamu melihat &quot;Sedang tutup&quot;. Tekan <b>Tandai buka</b> saat kafe buka.</p>
      ) : (
        <>
          <Legend />
          <SeatMapView map={map} onTap={(t) => setOpenId(t.id)} selected={openId} />
        </>
      )}

      {table && map.open && (
        <div className="sheet-bg" onClick={() => setOpenId(null)}>
          <div className="sheet" role="dialog" aria-label={table.label} onClick={(e) => e.stopPropagation()}>
            <div className="card-head">
              <b className="sheet-title">{table.label}</b>
              <button type="button" className="btn small" onClick={() => setOpenId(null)}>Selesai</button>
            </div>
            <p className="muted">Tap kursi yang terisi. <b>{table.occupied}</b> dari {table.seats} kursi terisi.</p>
            <div className="mj-seats">
              {Array.from({ length: table.seats }, (_, i) => {
                const on = i < table.occupied;
                return (
                  <button
                    key={i}
                    type="button"
                    className={`mj-seat ${on ? "on" : ""}`}
                    aria-pressed={on}
                    aria-label={`Kursi ${i + 1}`}
                    // Tapping the last taken seat frees it; any other seat fills up to it.
                    onClick={() => setOcc(table, on && i + 1 === table.occupied ? i : i + 1)}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>
            <div className="mj-quick">
              <button type="button" className="btn bigbtn" onClick={() => { setOcc(table, 0); setOpenId(null); }}>Kosong</button>
              <button type="button" className="btn bigbtn primary" onClick={() => { setOcc(table, table.seats); setOpenId(null); }}>Penuh</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
