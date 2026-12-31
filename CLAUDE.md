# 2027: The Year Under Construction

Personal goal planner for one year. Plan. Build. Track. Achieve. Setup and deployment steps are in `README.md`.

@AGENTS.md

## Working agreement

The owner builds this **one phase at a time**.

- Before significant changes: explain the approach, dependencies, database changes and risks.
- After each phase: what was built, files changed, database changes, tests run with results, and what is incomplete.
- Ask first before major architectural changes, destructive database changes, removing features, paid services, or integrations needing sensitive permissions. Decide smaller things and give the reason.
- Never: static mockups presented as finished, fake data in production features, buttons that do nothing, invented API capabilities, features silently simplified or removed, or work called complete before it is tested.

## Architecture

Next.js App Router, React, TypeScript, Tailwind 4, Supabase, React Flow, Recharts, Zod, date-fns.

- `src/lib`: all rules, as pure functions with no UI. New calculations go here with a unit test.
- `src/lib/actions.ts` turns each user action into a list of `Op`s. `ops.ts` applies them on screen; `data/backend.ts` saves the same list. Components call `commit(ops)` and never call Supabase.
- `src/lib/data/backend.ts` has two backends: Supabase, or this browser's storage when no keys are set. Both must behave the same.
- `src/components/app/workspace-provider.tsx` loads the whole plan once and holds it, with an ordered save queue that retries.
- `src/app/(auth)` is public. `src/app/(workspace)` needs a session; `src/proxy.ts` enforces that, so add new protected paths to its list.
- `CASCADE` in `ops.ts` mirrors the foreign keys. Change both together; a test compares them.

## Conventions

- Dates are `yyyy-MM-dd` strings in the user's own timezone. Never derive a day from a UTC timestamp or the server clock; use `today` from `useWorkspace()`.
- Forms use a Zod schema from `src/lib/validation.ts` and the `Form` components in `ui.tsx`. Every limit in a schema has a matching database constraint.
- Goal percentage, habit consistency, task completion, time and milestones stay separate. Never blend them into one score. No data shows an empty state, not a zero.
- Achievements are defined in `src/lib/achievements.ts`, measured only from recorded data, and never taken away. Every threshold is in `ACHIEVEMENT_RULES` at the top of that file; wording and progress follow it.
- Phones open the Year Map as a list. Their choice is saved apart from bigger screens (`src/lib/map-view.ts`).
- Moving a Year Map node changes its position only. Changing a parent always takes an explicit choice.
- British spelling in the interface. Buttons say what they do.
- Add a dependency only when there is no reasonable way without one.

## Design system

Experimental editorial constructivism with digital brutalism. Tokens live in `src/app/globals.css`.

- Red `#D52B26`, black `#171717`, cream `#F2EBDD`, yellow `#E9B83F`. Use `red-deep` for red text on cream.
- Anton for display, Space Grotesk for text, IBM Plex Mono for data.
- Square corners, thick borders, blueprint grid, diagonal hatch for what isn't built yet. No gradients as decoration, no glass effects, no soft shadows, no generic SaaS cards.
- Signature: "2027" drawn in 365 bricks, one per day.
- Works from 375px up, by keyboard, and with reduced motion. Never rely on colour alone.

## Database

Migrations in `supabase/migrations`, run in filename order. Never edit one that has been applied; add another.

- `profiles`; `categories` > `goals` (nested by `parent_goal_id`) > `milestones` (`kind` is milestone or project) > `tasks`; `habits` with versioned `habit_schedules`, `habit_pauses` and `habit_logs`; `progress_logs`; `notes`; `reflections` (one monthly review each); `activity`; `achievement_unlocks`; `map_links`; `integrations` and `integration_syncs` (unused, see `docs/integrations.md`).

Where this differs from the brief's suggested tables, and why:

- No `goal_nodes`: map positions sit on each record, so the map and the plan can't disagree. `map_links` is the brief's `goal_connections`.
- No stored `current_value` or `is_completed`: progress comes from logs, and completion from `completed_on`.
- No `achievements` table: the brief wants thresholds in code. Only unlocks are stored.
- `notes` holds reflections tied to a goal or date. No `avatar_url`, because no feature uses one.

## Security

- Row Level Security on every table, with a test that fails if one is missed.
- `user_id` defaults to `auth.uid()` and is never sent by the app. Child rows reference `(user_id, parent_id)`, so records can't attach to someone else's.
- The browser writes to Supabase directly, so server-side validation is done by database constraints, which can't be bypassed.
- Requests that send email use `supabaseEmail()`, so their links work in any browser. They land on `/auth/confirm`, then `/auth/finish`. Everything else uses `supabase()`.
- Only the project URL and publishable key are used. The service-role key must never reach the browser or the repository. `.env.example` holds blanks only.

## Testing

Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` before calling anything done, then use the feature in a browser at desktop and phone width.

- `tests/habits.test.ts`: schedules, streaks, pauses, timezones.
- `tests/domain.test.ts`: progress, hierarchy, achievements and their thresholds, map view.
- `tests/forms.test.tsx`: forms stay locked until the page is ready, so passwords never reach the address.
- `tests/email-links.test.ts`: email links don't depend on the browser that asked for them.
- `tests/database.test.ts`: the real migrations on embedded Postgres, including access between users.

## Status

| Phase | State |
| --- | --- |
| 1 Foundation | Built. Sign-up, saving and password reset confirmed live on Supabase by the owner |
| 2 Landing and dashboard | Built |
| 3 Goals and Year Map | Built |
| 4 Habits and tracking | Built |
| 5 Streaks and achievements | Built |
| 6 Analytics and reports | Partly built. Missing: filters, heatmaps, category breakdown, milestone timeline, monthly and year overviews, reflections with prompts, year-end report with PDF |
| 7 Polish and deployment | Partly built. Missing: tablet review, content security policy, live access check, GitHub and Vercel |
