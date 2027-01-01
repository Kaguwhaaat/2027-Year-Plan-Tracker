"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AuthError } from "@supabase/supabase-js";
import { LOCAL_KEY, startLocal } from "@/lib/data/backend";
import { supabase } from "@/lib/data/supabase-browser";
import { supabaseEmail } from "@/lib/data/supabase-email";
import { readEmailLink } from "@/lib/email-link";
import { hasSupabase, safeNext } from "@/lib/env";
import { forgotSchema, loginSchema, nameSchema, resetSchema, signupSchema } from "@/lib/validation";
import { Button, Form, TextField } from "./ui";

const REASON: Record<string, string> = {
    invalid_credentials: "That email and password don't match an account. Check both, or reset your password.",
    email_not_confirmed: "Confirm your email first. We sent you a link when you signed up.",
    user_already_exists: "There's already an account with that email. Log in instead.",
    weak_password: "Choose a stronger password with at least 8 characters.",
    same_password: "Choose a password you haven't used here before.",
    over_email_send_rate_limit: "No more emails can be sent right now. Try again in a minute. If that fails, the hourly limit is used up, so try again in an hour.",
    email_address_not_authorized: "This site can't send email to that address yet. Its owner needs to set up an email service in Supabase.",
    over_request_rate_limit: "Too many attempts. Wait a few minutes, then try again.",
};
const explain = (e: AuthError) =>
  REASON[e.code ?? ""] ?? (e.name === "AuthRetryableFetchError" ? "Couldn't reach the server. Check your connection and try again." : e.message);
const confirmUrl = (next: string) => `${window.location.origin}/auth/confirm?next=${encodeURIComponent(next)}`;

function Frame({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <>
      <h1 className="display text-5xl sm:text-6xl">{title}</h1>
      {intro && <div className="mt-4">{intro}</div>}
      <div className="mt-8">{children}</div>
    </>
  );
}
const linkClass = "font-semibold underline decoration-2 underline-offset-4 hover:text-mark-ink";
const Sent = ({ children }: { children: ReactNode }) => (
  <div role="status" className="grid gap-2 border-2 border-ink bg-accent p-4 font-medium">{children}
    <p>Nothing after a few minutes? Look in your spam folder, and mark the email as not spam so the next one reaches your inbox.</p></div>
);

export function LocalStart() {
  const router = useRouter();
  const [existing, setExisting] = useState<string | null>(null);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(LOCAL_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (raw) setExisting(JSON.parse(raw).profile.display_name || "your plan");
    } catch { /* unreadable storage: offer a fresh start */ }
  }, []);
  return (
    <Frame title={existing ? "Welcome back" : "Start on this device"}
      intro={<p>This copy isn&apos;t connected to a Supabase project, so there are no accounts yet. Your plan is saved in this browser only, and clearing browser data removes it.</p>}>
      {existing ? (
        <Button size="lg" onClick={() => router.push("/overview")}>Open {existing === "your plan" ? existing : `${existing}'s plan`}</Button>
      ) : (
        <Form schema={nameSchema} onValid={(v) => { startLocal(v.display_name); router.push("/onboarding"); }}>
          <TextField label="Your name" name="display_name" autoComplete="given-name" />
          <Button type="submit" size="lg">Start building</Button>
        </Form>
      )}
    </Frame>
  );
}

export function LoginForm() {
  const router = useRouter();
  const q = useSearchParams();
  if (!hasSupabase) return <LocalStart />;
  return (
    <Frame title="Log in" intro={q.get("error") === "link" ? <p role="alert" className="border-2 border-danger bg-panel p-3">That email link has expired or was already used. If you were confirming your account, try logging in. If you were resetting your password, ask for a new link below.</p> : undefined}>
      <Form schema={loginSchema} onValid={async (v) => {
        const { error } = await supabase().auth.signInWithPassword(v);
        if (error) return explain(error);
        router.replace(safeNext(q.get("next")));
        router.refresh();
      }}>
        <TextField label="Email" name="email" type="email" autoComplete="email" />
        <TextField label="Password" name="password" type="password" autoComplete="current-password" />
        <Button type="submit" size="lg">Log in</Button>
      </Form>
      <p className="mt-6"><Link className={linkClass} href="/forgot-password">Reset your password</Link></p>
      <p className="mt-2">New here? <Link className={linkClass} href="/signup">Create an account</Link></p>
    </Frame>
  );
}

export function SignupForm() {
  const router = useRouter();
  const [sent, setSent] = useState("");
  if (!hasSupabase) return <LocalStart />;
  return (
    <Frame title="Create your account">
      {sent ? <Sent><p>Check {sent} for a confirmation link. It opens your new plan, on any device.</p>
        {/* Supabase sends nothing to an address that already has an account, and doesn't say so, to keep that private. */}
        <p>If that address already has an account, no email is sent. <Link className="underline underline-offset-4" href="/login">Log in</Link> or <Link className="underline underline-offset-4" href="/forgot-password">reset your password</Link> instead.</p></Sent> : (
        <Form schema={signupSchema} onValid={async ({ display_name, email, password }) => {
          const { data, error } = await supabaseEmail().auth.signUp({ email, password, options: { data: { display_name }, emailRedirectTo: confirmUrl("/onboarding") } });
          if (error) return explain(error);
          if (!data.session) return setSent(email);
          const { error: failed } = await supabase().auth.setSession(data.session);
          if (failed) return explain(failed);
          router.replace("/onboarding");
          router.refresh();
        }}>
          <TextField label="Your name" name="display_name" autoComplete="name" />
          <TextField label="Email" name="email" type="email" autoComplete="email" />
          <TextField label="Password" name="password" type="password" autoComplete="new-password" hint="At least 8 characters" />
          <Button type="submit" size="lg">Create account</Button>
        </Form>
      )}
      <p className="mt-6">Already have an account? <Link className={linkClass} href="/login">Log in</Link></p>
    </Frame>
  );
}

export function ForgotForm() {
  const [sent, setSent] = useState("");
  if (!hasSupabase) return <LocalStart />;
  return (
    <Frame title="Reset your password" intro={<p>Enter your email and we&apos;ll send a link to choose a new one.</p>}>
      {sent ? <Sent><p>If {sent} has an account, a reset link is on its way. It works once, on any device.</p></Sent> : (
        <Form schema={forgotSchema} onValid={async ({ email }) => {
          const { error } = await supabaseEmail().auth.resetPasswordForEmail(email, { redirectTo: confirmUrl("/reset-password") });
          if (error) return explain(error);
          setSent(email);
        }}>
          <TextField label="Email" name="email" type="email" autoComplete="email" />
          <Button type="submit" size="lg">Send reset link</Button>
        </Form>
      )}
      <p className="mt-6"><Link className={linkClass} href="/login">Back to log in</Link></p>
    </Frame>
  );
}

/** Email links land here with the session after the #, which only the browser can read. */
export function FinishLink() {
  const router = useRouter();
  const q = useSearchParams();
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const link = readEmailLink(window.location.hash, q.get("next"));
    // Take the session out of the address and the browser history before doing anything else.
    window.history.replaceState(null, "", window.location.pathname);
    const fail = () => router.replace("/login?error=link");
    if (!hasSupabase || !link) return fail();
    supabase().auth.setSession({ access_token: link.access_token, refresh_token: link.refresh_token }).then(({ error }) => {
      if (error) return fail();
      router.replace(link.next);
      router.refresh();
    }, fail);
  }, [q, router]);
  return <Frame title="Opening your link"><p role="status">This only takes a moment.</p></Frame>;
}

export function PasswordForm({ onDone }: { onDone: () => void }) {
  return (
    <Form schema={resetSchema} onValid={async ({ password }) => {
      const { error } = await supabase().auth.updateUser({ password });
      if (error) return error.name === "AuthSessionMissingError" ? "This reset link has expired. Ask for a new one from the log in page." : explain(error);
      onDone();
    }}>
      <TextField label="New password" name="password" type="password" autoComplete="new-password" hint="At least 8 characters" />
      <TextField label="Repeat new password" name="confirm" type="password" autoComplete="new-password" />
      <Button type="submit">Save new password</Button>
    </Form>
  );
}
export function ResetForm() {
  const router = useRouter();
  if (!hasSupabase) return <LocalStart />;
  return <Frame title="Choose a new password"><PasswordForm onDone={() => { router.replace("/overview"); router.refresh(); }} /></Frame>;
}
