import { NextResponse } from "next/server";
import { loadPublicMap } from "@/lib/kursi-server";

// Public, no login. Vercel's cache answers repeat visitors for 10 seconds, so many guests
// refreshing at once still cost Supabase only a few small reads per minute.
export const dynamic = "force-dynamic";

export async function GET() {
  const res = await loadPublicMap();
  if ("error" in res) return NextResponse.json(res, { status: 503, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json(res.map, {
    headers: { "Cache-Control": "public, max-age=0, s-maxage=10, stale-while-revalidate=30" },
  });
}
