import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { configProblem, supabaseKey, supabaseUrl } from "@/lib/supabase/env";

// Refreshes the Supabase session cookie and sends signed-out visitors to /login.
export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  // The app's install files must load without a login, and the database's timer calls /api/push with its own secret.
  if (path === "/sw.js" || path === "/manifest.webmanifest" || path.startsWith("/icons/") || path.startsWith("/api/push/"))
    return NextResponse.next();
  // The public seat map for guests (no login, no session cookie): /kursi and its data /api/kursi.
  if (path === "/kursi" || path.startsWith("/kursi/") || path === "/api/kursi") return NextResponse.next();
  const isPublic = path.startsWith("/login") || path.startsWith("/setup");
  if (configProblem()) {
    if (isPublic) return NextResponse.next();
    return NextResponse.redirect(new URL("/setup", request.url));
  }

  let response = NextResponse.next({ request });
  try {
    const supabase = createServerClient(supabaseUrl, supabaseKey, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    });
    // getSession reads the cookie (and refreshes it when expired) without a round trip to Supabase on every
    // click. It only decides where to route; the database's row-level security still checks every query.
    const { data: { session } } = await supabase.auth.getSession();
    if (!session && !isPublic) return NextResponse.redirect(new URL("/login", request.url));
  } catch (e) {
    console.error("Supabase session check failed", e);
    if (!isPublic) return NextResponse.redirect(new URL("/setup", request.url));
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
