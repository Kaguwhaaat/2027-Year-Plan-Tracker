import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL } from "../env";

let client: SupabaseClient | undefined;
/**
 * Only for requests that send an email. The normal client leaves a cookie behind that the link then depends on, so
 * those links fail on any other browser or device. This one doesn't, and it never stores a session of its own.
 */
export const supabaseEmail = () => (client ??= createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "email-requests" },
}));
