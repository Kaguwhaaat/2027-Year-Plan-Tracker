import { safeNext } from "./env";

export type EmailLink = { access_token: string; refresh_token: string; next: string };

/** Reads what Supabase adds after the # of an email link. Null means the link was refused, used up or incomplete. */
export function readEmailLink(hash: string, next: string | null): EmailLink | null {
  const q = new URLSearchParams(hash.replace(/^#/, ""));
  const access_token = q.get("access_token");
  const refresh_token = q.get("refresh_token");
  if (q.has("error") || !access_token || !refresh_token) return null;
  return { access_token, refresh_token, next: q.get("type") === "recovery" ? "/reset-password" : safeNext(next, "/onboarding") };
}
