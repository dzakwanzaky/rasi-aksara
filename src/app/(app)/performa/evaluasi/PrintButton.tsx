"use client";

export function PrintButton() {
  return <button type="button" className="btn small" onClick={() => window.print()}>Simpan PDF / cetak</button>;
}
