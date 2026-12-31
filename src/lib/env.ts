export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
/** Without keys the app keeps everything in this browser instead. */
export const hasSupabase = Boolean(SUPABASE_URL && SUPABASE_KEY);

/** Only same-site paths are allowed as a post-login destination. */
export const safeNext = (next: string | null | undefined, fallback = "/overview") =>
  next && /^\/(?![/\\])/.test(next) ? next : fallback;
