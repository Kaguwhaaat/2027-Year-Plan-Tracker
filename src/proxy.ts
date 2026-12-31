import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { hasSupabase, safeNext, SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";

const PROTECTED = ["/overview", "/map", "/goals", "/tracker", "/analytics", "/reflections", "/reports", "/achievements", "/settings", "/onboarding"];
const AUTH_ONLY = ["/login", "/signup"];

/** Keeps the Supabase session fresh and turns away signed-out visitors before a protected page renders. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (!hasSupabase) return response;

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list, headers) {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims);
  const { pathname, search } = request.nextUrl;

  const redirect = (to: string) => {
    const r = NextResponse.redirect(new URL(to, request.url));
    response.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  };
  if (!signedIn && PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`)))
    return redirect(`/login?next=${encodeURIComponent(pathname + search)}`);
  if (signedIn && AUTH_ONLY.includes(pathname)) return redirect(safeNext(request.nextUrl.searchParams.get("next")));
  return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\.(?:svg|png|jpg|webp)$).*)"] };
