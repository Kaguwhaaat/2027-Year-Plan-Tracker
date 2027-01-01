# 2027: The Year Under Construction

Plan. Build. Track. Achieve. A personal goal planner for one year: a Year Map, goals with six ways to measure progress, habits with schedule-aware streaks, analytics and achievements.

Next.js (App Router), React, TypeScript, Tailwind CSS, Supabase, React Flow, Recharts, Zod.

## Run it

Needs Node 20.9 or later.

```
npm install
npm run dev
```

Open http://localhost:3000. With no Supabase keys the app runs in **browser-only mode**: everything works, but there are no accounts and the plan lives in that browser's storage. Use "Try a sample plan" on the first setup screen to see it full.

## Connect Supabase

1. Create a project at supabase.com.
2. In the SQL editor, run each file in `supabase/migrations` once, in filename order, on the empty project. They create the tables, constraints, triggers and row-level security policies. When an update adds a file, run just that one.
3. Copy `.env.example` to `.env.local` and fill in the project URL and **publishable** key. Never use the secret or service-role key here: these values reach the browser.
4. Under Authentication > URL Configuration, set the Site URL to your address and add these redirect URLs:
   - `http://localhost:3000/auth/confirm**`
   - `https://YOUR-DOMAIN/auth/confirm**`
5. Restart the dev server.

Before real use, set up your own SMTP provider in Supabase, under Authentication > Emails > SMTP Settings. The live site sends through a separate Gmail account with an app password, which is kept only in Supabase. A new sender can land in spam at first; a provider with your own domain is more reliable. Its built-in email sends 2 messages an hour, and only to members of your Supabase organisation. A plan made in browser-only mode is not moved to an account.

## Deploy

1. Push to GitHub. CI runs lint, types, tests (in two timezones) and a build.
2. In Vercel, choose Add New > Project and import the repository. The default settings are right.
3. Before deploying, open Environment Variables and add the two names from `.env.example`, with the values from your `.env.local`. Use the publishable key, never the secret one.
4. Deploy, and copy the address Vercel gives you.
5. In Supabase, open Authentication > URL Configuration. Set the Site URL to that address and add `https://YOUR-DOMAIN/auth/confirm**` to the redirect URLs. Keep the localhost one for development.
6. On the live address, check that you can log in, that a change survives a reload, and that a password reset email opens the live site.

After that, every push to `main` deploys itself. Vercel doesn't wait for CI, so check that CI passed.

`NEXT_PUBLIC_` values are fixed at build time, so redeploy after changing them.

### Security policy

`src/lib/csp.ts` lists what a page may load and which addresses it may contact: this site and your Supabase project. A new outside service (fonts, images, analytics) stays blocked until it is added there.

## Checks

```
npm run lint
npm run typecheck
npm test
npm run build
```

`tests/database.test.ts` runs the real migrations in an embedded Postgres and checks that one user cannot read or change another's rows.

## How it is laid out

| Path | What it holds |
| --- | --- |
| `src/lib` | Rules with no UI: dates, streaks, progress, hierarchy, achievements, analytics |
| `src/lib/ops.ts`, `src/lib/data` | Changes as small operations, saved to Supabase or the browser |
| `src/components` | Views, forms, charts and the Year Map |
| `src/app` | Routes; `(auth)` is public, `(workspace)` needs a session |
| `supabase/migrations` | Database schema and security policies |

## Rules worth knowing

- **Streaks** count only what the schedule asked for. Unscheduled and paused days never break one, and today stays open until it ends in the timezone chosen in Settings. Editing a schedule does not rewrite history. The full rules head `src/lib/habits.ts`.
- **Weekly habit targets** always run Monday to Sunday.
- **Moving a node** on the Year Map changes only its position. Changing where it belongs takes a connection you confirm.
- **Achievements** are worked out from recorded data and are kept once earned.
- **Reminders** appear only while the app is open in a tab.
