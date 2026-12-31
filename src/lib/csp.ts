/**
 * The content security policy: what a page may load and who it may talk to.
 * Scripts run only with this request's one-time code, so injected ones can't. The app and its Supabase project are the only
 * addresses it can send data to. Styles allow inline because React and the Year Map position things with style attributes.
 */
export function contentSecurityPolicy({ nonce, supabaseUrl, dev, https }: { nonce: string; supabaseUrl: string; dev: boolean; https: boolean }): string {
  const supabase = supabaseUrl ? ` ${new URL(supabaseUrl).origin}` : "";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${supabase}${dev ? " ws:" : ""}`,
    "object-src 'none'",
    "frame-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(https ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}
