import { createServerClient } from "@supabase/ssr";
import type { EmailOtpType } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { hasSupabase, safeNext, SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";

/** Landing point for sign-up confirmation and password-reset emails. */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const to = (path: string) => NextResponse.redirect(new URL(path, request.url));
  if (!hasSupabase) return to("/login");

  const jar = await cookies();
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list) => list.forEach(({ name, value, options }) => jar.set(name, value, options)),
    },
  });
  const code = q.get("code");
  const token_hash = q.get("token_hash");
  const type = q.get("type") as EmailOtpType | null;
  // Links we send now carry the session after the #. The server never sees that part, but browsers keep it on a redirect.
  if (!code && !token_hash && !q.has("error"))
    return to(`/auth/finish?next=${encodeURIComponent(safeNext(q.get("next"), "/onboarding"))}`);
  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : token_hash && type
      ? await supabase.auth.verifyOtp({ token_hash, type })
      : { error: new Error("missing token") };
  return to(error ? "/login?error=link" : safeNext(q.get("next"), "/onboarding"));
}
