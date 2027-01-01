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
- Achievements are measured only from recorded data and never taken away. The six certificates are in `src/lib/achievements.ts`. Awards made from the person's own goals, habits, plans and numbers are in `src/lib/personal-awards.ts`. Every threshold is at the top of its file (`ACHIEVEMENT_RULES`, `PERSONAL_RULES`); wording, progress and badges follow it.
  - A personal award's key holds its number and the record's id. The first line of its stored evidence is its name, so it outlives a renamed or deleted goal: read it with `readUnlock()`.
  - Progress marks need something that builds up. Habit goals show consistency, so they only have a "finished" award. Nothing rewards writing reflections, because they are optional.
- The Numbers (`/analytics`) keeps its filters in the address. `src/lib/numbers.ts` reads them, narrows the plan and does every sum. Past progress is worked out against today's plan and its line starts at the first record; the page says so.
  - Its charts are ours, in `src/components/numbers`: `Plot` (bars and lines), `heatmap.tsx`, `timeline.tsx`. Recharts still draws the Overview, goal and landing charts. `src/lib/plot.ts` holds their sums: steps up the side, keys, and the timeline's window.
  - Anything that can be pointed at can be opened. `Ledger` lists the records behind it, which come from `src/lib/behind.ts` and must add up to the figure; a test checks every measure. A figure of 0% still opens, because sessions were due.
  - A mouse points and clicks; a finger chooses, then uses Show records; keys step along (`role="slider"`) and Enter opens. Mark anything dragged sideways `data-drag`, or the swipe changes tab.
  - A change of filter moves the marks already there (`plot-bar`, `plot-moves`). Keep their keys by position.
- Reflections (`/reflections`) are rows in `notes`; the questions are `PROMPTS` in `src/lib/reflections.ts`. An entry stores the question it answered, so rewording one never changes past entries. Goal pages show the same entries through `ReflectionEntry`. Monthly reviews are separate (`reflections` table) and stay on The Numbers.
- Reports (`/reports?period=2027-06` or `2027`) come from `buildReport` in `src/lib/reports.ts`, which reuses the sums in `numbers.ts`. `src/components/report/document.tsx` is the page and the PDF; `story.tsx` is the full-screen version, and a slide exists only when it has something to show. Every figure carries a `SourceTag`. Anything new on screen that isn't part of the report needs `print:hidden`.
- The story's music is written in `src/lib/score.ts` and played by `src/components/report/music.ts` with Web Audio: no recordings, no downloads. The tune is the period's own activity. A slide lasts exactly four bars, so cuts land on the beat; change the tempo there and the slides follow. It starts only from the Play story button, and the mute choice is kept in this browser.
- The story's touchable parts are in `src/components/report/play.tsx`: guesses, the card pack, the cards and the goal carousel. `storyGuess` in `reports.ts` decides what is asked: every choice is real, and nothing is asked when the top two are level. Guesses are never saved or scored.
  - Left to play, each one opens itself and the story moves on. Once the reader is handling something (`held`), it waits for them. Back, Next and the arrow keys always skip.
  - A swipe inside the pack or carousel must not reach the dialog, which would change slide.
- The report page builds as it is scrolled: mark a part `on-scroll-*` and `components/use-build.ts` makes it wait. Its parent is what's watched. Anything moved by scrolling needs `@media screen`, or it prints.
- `src/lib/city.ts` turns the period into towers (a day each, or a week each for a year) whose heights add up to the report's total; `city.tsx` draws them, moving in the story and still on the page and PDF. `poster.tsx` holds the other marks. Any number on them is a real figure.
- Story motion: hard steps, nothing that flashes the whole screen, looping things carry `.loop` so Pause stops them. With reduced motion the story opens still and silent. Text over a picture needs its own solid ground.
- Phones open the Year Map as a list. Their choice is saved apart from bigger screens (`src/lib/map-view.ts`).
- The Year Map's 3D view (`components/map/solid.tsx`) stands up the Canvas's own positions, so it never has an arrangement of its own and nothing can be moved there. Heights are by kind (`STAND`); only a goal's filled side is a figure, its percentage.
  - `src/lib/map-3d.ts` is the camera, fitting, drawing order and arrow keys, all tested. `scene.ts` draws on a plain canvas and knows nothing of React. It reads colours and fonts from the page through a hidden element, because a canvas can't use `light-dark()`.
  - It draws only when something changes: call `paint()`, never a running loop. A canvas can't be read aloud, so the arrow keys speak each block and List remains the full outline.
  - Its last view is saved as `camera`, or `phoneCamera` on phones.
- Moving a Year Map node changes its position only. Changing a parent always takes an explicit choice.
- British spelling in the interface. Buttons say what they do.
- Add a dependency only when there is no reasonable way without one.

## Design system

Experimental editorial constructivism with digital brutalism. Tokens live in `src/app/globals.css`.

- Colours are roles, never hex codes in a page. `src/app/themes.css` fills them in for four schemes (Construction, the original red `#D52B26`, black `#171717`, cream `#F2EBDD` and yellow `#E9B83F`; Blueprint; Greenhouse; Fly poster), each in light and dark. `tests/theme.test.ts` checks every pair for contrast.
  - `main` fills under white text; `accent` fills under dark text (`bg-accent` sets that text itself). `mark` is for bars and lines, `mark-ink` for coloured text.
  - `ink`, `paper`, `panel`, `field`, `shade`, `line` and `muted` swap in dark mode. `coal` and `chalk` don't: use `bg-coal text-paper` for slabs that are always dark.
  - `danger` and `danger-ink` mean error, missed or overdue, and stay red in every scheme.
  - Item colours can be any hex: show them through `hue()` and `inkOn()`, which pick a visible shade and readable text for each mode with `light-dark()`. `PALETTE` is what `ColorField` offers. `.poster` keeps report posters the same in both modes, and paper always prints light.
- "Your own" scheme is three colours (`theme_custom`). `makeScheme` in `src/lib/theme.ts` works out every role from them and moves any that couldn't be read, using `src/lib/colour.ts`. A new role goes in `ROLES`, `themes.css` and the readability test. The page gets it as the `own-colours` style tag, built only from checked hex codes.
- The choice is saved on the profile and in a `theme` cookie, so the server sends the right colours first time. If the database lacks the columns, the app keeps it on the device and says so.
- Anton for display, Space Grotesk for text, IBM Plex Mono for data.
- Square corners, thick borders, blueprint grid, diagonal hatch for what isn't built yet. No gradients as decoration, no glass effects, no soft shadows, no generic SaaS cards.
- Motion across the site lives in `globals.css`. Everyday pages only move in answer to the person: buttons lift and press (`press`), the menu marker slides. The landing page carries the big effects.
  - `skyline.tsx` is decoration and its heights mean nothing; the report's `city.tsx` is real data. Don't swap them.
  - `on-scroll-*` parts need `useBuild` above them (`Builds` on the landing page). Layers that shift as you scroll are plain CSS and simply stay put in browsers without scroll timelines.
  - Anything that keeps moving by itself carries `.loop` inside `[data-stage]`, which needs a pause button. Elsewhere it plays once.
  - Every everyday page opens with `PageHeader`: one slim bar with the title, a short plain-text `intro`, a small drawing from `page-art.tsx` and the page's buttons. Keep `intro` to one line on a phone. A goal's slab is its category's colour. `Section` titles are ink labels.
  - `CheckBox` stamps only a tick the person just made; pass `stamp` for the word. Key it by date where one row shows different days.
  - Only things that open when clicked lean or lift. Map lines draw when the map or a branch opens (`drawLines`), not when panning brings them into view.
  - Charts wait for the reader with `useBuild`; their numbers never change on the way.
  - Pages rendered on the server can't call helpers from `ui.tsx`, such as `cx`. The build doesn't catch this; opening the page does.
- Everyday pages fit one screen. `components/panes.tsx` does it; the `one:` variant in `globals.css` is a window of at least 64rem by 40rem.
  - In `one`, the page stays still and each panel scrolls inside itself. Below `lg`, sections are tabs to tap or swipe and the page scrolls. A short, wide or zoomed-in window shows every panel and scrolls as a whole, so nothing is ever trapped. Paper ignores all of it.
  - `Panes` takes the page's sections. `slot` makes some share one place on a big screen; `always` keeps tabs everywhere. Opened tabs stay in the page so typed text is kept. `Fit` is something fixed above something that scrolls, and `Scroll` is the part that scrolls: it takes keyboard focus only when it can move, and keeps its place when someone goes Back.
  - Inside a panel use container sizes (`@2xl:`), not window sizes (`md:`). The report is `plain`, because paper needs window sizes.
  - Analytics keeps its open part in the address (`?part=month`), and older `#month` links still work. A page with no `PageHeader` needs its own top padding.
- Logo: `Crane` and `Logo` in `src/components/logo.tsx`, where the 7 is a crane lowering the last brick into the 0. It takes the text colour around it and has real holes, so it needs no version per background. `icon.svg` is the small version, on a 2-unit grid so it stays sharp at 16px. `apple-icon.png` and `opengraph-image.png` are pictures of the same shapes: redraw them if the logo changes.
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
- `src/proxy.ts` sends the content security policy from `src/lib/csp.ts`, with a new script code on every request, so every page renders on request (`connection()` in the root layout). Anything loaded from another address must be added there. Import Zod from `@/lib/zod`, never `zod`.
- Only the project URL and publishable key are used. The service-role key must never reach the browser or the repository. `.env.example` holds blanks only.

## Testing

Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` before calling anything done, then use the feature in a browser at desktop and phone width.

- `tests/dates.test.ts`: day arithmetic across clock changes and leap years.
- `tests/habits.test.ts`: schedules, streaks, pauses, timezones.
- `tests/domain.test.ts`: progress, hierarchy, achievements and their thresholds, map view.
- `tests/personal-awards.test.ts`: when each personal award is earned and isn't, names that last, database limits.
- `tests/numbers.test.ts`: filters, date ranges, summaries that must add up, heatmap days, progress history, milestone timeline.
- `tests/behind.test.ts`: records behind every figure add up to it, streak positions, chart steps, the timeline's zoom and window.
- `tests/map-3d.test.ts`: the 3D camera, fitting any plan on screen, which block is in front, arrow keys, the saved view.
- `tests/reflections.test.ts`: search, filters, grouping, form limits.
- `tests/reports.test.ts`: periods, streaks inside a period, totals that must agree, story slides, guesses, reflections offered.
- `tests/story.test.ts`: the city adds up to the report, the tune, slide length.
- `tests/panes.test.ts`: which tab a key or a swipe moves to.
- `tests/theme.test.ts`: contrast in every scheme and mode, 4,096 mixes of someone's own colours, item colours, the saved choice.
- `tests/csp.test.ts`: the security policy.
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
| 6A Filters and The Numbers | Built |
| 6B Reflections | Built |
| 6C Monthly and yearly reports | Built |
| 7 Polish and deployment | Live at https://2027-year-plan-tracker.vercel.app. Email goes through a separate Gmail account set up by the owner in Supabase; new mail may land in spam until it has a reputation or its own domain |
| Reports redesign: music, moving visuals, brutalist style | Built from the owner's reference image |
| 8 Colour schemes, light and dark mode | Built. `20270103000000_theme.sql` is applied on the live database |
| 9 More achievements from the user's own goals, habits, plans and analytics | Built, no database change |
| 10 Photos and media | Set aside by the owner for now |
| 11 Interactive story: card pack, reveals, carousel, scroll effects | Built, no database change |
| 12A Motion and brutalist style: landing page, buttons, menu, loading, sign-in | Built, no database change |
| 12B The same for Overview, goals, tracker, map and the other pages | Built, no database change |
| 13 Own colour scheme, any colour for items, logo | Colours built. `20270104000000_own_scheme.sql` is applied on the live database. Logo: the crane, chosen by the owner, is in place everywhere |
| 14 Everyday pages fit one screen: panels scroll on desktop, tabs on phones, slimmer headers | Built, no database change |
| 15 Livelier, interactive Analytics | Built, no database change |
| 16 3D view of the Year Map, beside Canvas and List | Built, no database change |

### Decided by the owner for reports

- Reports come monthly and yearly, open all year and labelled "So far" until the period ends. The experience is similar to Spotify Wrapped, in this design system.
- "Save as PDF" is a working button: a print layout and the browser's own print window, with no dependency.
- Each figure is marked Recorded or Calculated. The user picks which reflections to include; none by default.
