import { hasSeats, tableState, type SeatMap, type SeatTable } from "@/lib/kursi";

type Props = {
  map: SeatMap;
  /** When given, tables are buttons (staff page). */
  onTap?: (t: SeatTable) => void;
  selected?: number | null;
  /** Highlight these tables (admin: overlapping boxes). */
  warn?: Set<number>;
};

function Seats({ t }: { t: SeatTable }) {
  if (!hasSeats(t)) return null;
  const n = Math.min(t.seats, 30);
  return (
    <span className="sm-seats" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => <i key={i} className={i < t.occupied ? "on" : undefined} />)}
    </span>
  );
}

function label(t: SeatTable) {
  if (!hasSeats(t)) return t.label;
  const free = Math.max(t.seats - t.occupied, 0);
  return `${t.label}: ${free} dari ${t.seats} kursi kosong`;
}

/** The floor map, one grid per area, like a cinema seat map. Green = empty, amber = partly, grey = full. */
export function SeatMapView({ map, onTap, selected, warn }: Props) {
  return (
    <div className="sm">
      {map.zones.map((z) => {
        const tables = map.tables.filter((t) => t.zone_id === z.id);
        return (
          <section key={z.id} className="sm-zone">
            <h3>{z.name}</h3>
            <div className="sm-grid" style={{ gridTemplateColumns: `repeat(${z.cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${z.rows}, minmax(64px, auto))` }}>
              {tables.map((t) => {
                const cls = `sm-t ${t.shape} ${tableState(t)}${selected === t.id ? " sel" : ""}${warn?.has(t.id) ? " warnbox" : ""}`;
                const style = { gridColumn: `${t.x} / span ${t.w}`, gridRow: `${t.y} / span ${t.h}` };
                const inner = (
                  <>
                    <b>{t.label}</b>
                    {hasSeats(t) && <small>{t.occupied >= t.seats ? "Penuh" : `${t.seats - t.occupied}/${t.seats} kosong`}</small>}
                    <Seats t={t} />
                  </>
                );
                return onTap && hasSeats(t) ? (
                  <button key={t.id} type="button" className={cls} style={style} onClick={() => onTap(t)} aria-label={label(t)}>{inner}</button>
                ) : (
                  <div key={t.id} className={cls} style={style} aria-label={label(t)} role={hasSeats(t) ? "img" : undefined}>{inner}</div>
                );
              })}
              {!tables.length && <p className="muted small sm-empty">Belum ada meja di area ini.</p>}
            </div>
          </section>
        );
      })}
    </div>
  );
}

export function Legend() {
  return (
    <p className="sm-legend">
      <span><i className="kosong" />Kosong</span>
      <span><i className="sebagian" />Sebagian terisi</span>
      <span><i className="penuh" />Penuh</span>
    </p>
  );
}
