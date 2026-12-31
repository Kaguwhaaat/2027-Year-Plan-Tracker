import { afterEach, expect, it, vi } from "vitest";
import { readEmailLink } from "@/lib/email-link";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetModules(); });

it("asks for links that work without a cookie from the same browser", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "test-key");
  const sent: Record<string, unknown>[] = [];
  vi.stubGlobal("fetch", async (_: unknown, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)));
    return new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
  });
  vi.resetModules();
  const { supabaseEmail } = await import("@/lib/data/supabase-email");
  await supabaseEmail().auth.resetPasswordForEmail("a@example.com", { redirectTo: "http://localhost:3000/auth/confirm" });
  await supabaseEmail().auth.signUp({ email: "a@example.com", password: "long enough" });
  expect(sent).toHaveLength(2);
  for (const body of sent) expect(body.code_challenge ?? null).toBeNull();
});

it("reads a good link, and sends resets to the new password page", () => {
  const tokens = "#access_token=a&refresh_token=r";
  expect(readEmailLink(`${tokens}&type=signup`, "/onboarding")).toEqual({ access_token: "a", refresh_token: "r", next: "/onboarding" });
  expect(readEmailLink(`${tokens}&type=recovery`, "/onboarding")?.next).toBe("/reset-password");
});

it("refuses expired or incomplete links, and never leaves the site", () => {
  expect(readEmailLink("#error=access_denied&error_code=otp_expired", null)).toBeNull();
  expect(readEmailLink("#access_token=a", null)).toBeNull();
  expect(readEmailLink("", null)).toBeNull();
  expect(readEmailLink("#access_token=a&refresh_token=r&type=signup", "//evil.example")?.next).toBe("/onboarding");
});
