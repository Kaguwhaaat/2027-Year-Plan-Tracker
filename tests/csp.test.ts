import { describe, expect, it } from "vitest";
import { contentSecurityPolicy } from "@/lib/csp";

const base = { nonce: "abc", supabaseUrl: "https://project.example/rest", dev: false, https: true };
const part = (policy: string, name: string) => policy.split("; ").find((p) => p.startsWith(`${name} `) || p === name);

describe("content security policy", () => {
  it("runs only scripts that carry the request's code", () => {
    const s = part(contentSecurityPolicy(base), "script-src")!;
    expect(s).toContain("'nonce-abc'");
    expect(s).not.toMatch(/unsafe|\*|https?:/);
  });
  it("sends data only to the app and its own Supabase project", () => {
    expect(part(contentSecurityPolicy(base), "connect-src")).toBe("connect-src 'self' https://project.example");
    expect(part(contentSecurityPolicy({ ...base, supabaseUrl: "" }), "connect-src")).toBe("connect-src 'self'");
  });
  it("can't be framed, and loosens only for development", () => {
    expect(contentSecurityPolicy(base)).toContain("frame-ancestors 'none'");
    expect(contentSecurityPolicy({ ...base, dev: true })).toContain("'unsafe-eval'");
    expect(contentSecurityPolicy({ ...base, https: false })).not.toContain("upgrade-insecure-requests");
  });
});
