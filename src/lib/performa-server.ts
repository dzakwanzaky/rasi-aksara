import type { SupabaseClient } from "@supabase/supabase-js";
import type { Row } from "./performa";

/** The next morning's prepare checks, which judge the closing prepare of `to` (the last day shown). */
export async function nextCekRows(supabase: SupabaseClient, to: string): Promise<Row[]> {
  const d = new Date(to + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + 1);
  const { data } = await supabase.from("checklist_entries")
    .select("check_date, key, done, done_by, done_at, value")
    .eq("check_date", d.toISOString().slice(0, 10)).like("key", "opening:cek-%").eq("done", true);
  return (data ?? []) as Row[];
}
