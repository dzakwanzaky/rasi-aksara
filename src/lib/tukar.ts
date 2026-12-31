// Tukar shift lewat app (Zaky, 31 Des 2026): staff asks -> teammate agrees -> owner approves -> schedule changes.
// The rules live in the database functions of migration 0028.

export type SwapStatus = "menunggu_teman" | "menunggu_owner" | "disetujui" | "ditolak_teman" | "ditolak" | "batal";

export type Swap = {
  id: number;
  work_date: string;
  from_user: string;
  from_shift: string;
  to_user: string;
  to_shift: string;
  alasan: string | null;
  status: SwapStatus;
  created_at: string;
  decided_by: string | null;
};

export const SWAP_COLS = "id, work_date, from_user, from_shift, to_user, to_shift, alasan, status, created_at, decided_by";

export const STATUS_LABEL: Record<SwapStatus, string> = {
  menunggu_teman: "Menunggu persetujuan teman",
  menunggu_owner: "Menunggu persetujuan owner",
  disetujui: "Disetujui, jadwal sudah diubah",
  ditolak_teman: "Ditolak teman",
  ditolak: "Ditolak owner",
  batal: "Dibatalkan",
};

export const isOpen = (s: SwapStatus) => s === "menunggu_teman" || s === "menunggu_owner";
