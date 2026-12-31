-- Phase 1 additions. Nothing is dropped and no stored value is changed.
--
-- The browser talks to Supabase directly, so anyone signed in can call the API without going through the
-- app's forms. These rules are the server-side validation: they hold however a write arrives.

-- Free text and numbers -------------------------------------------------------

alter table public.profiles
  add constraint profile_timezone_format check (timezone ~ '^[A-Za-z0-9_+/-]{1,64}$'),
  add constraint profile_priorities_size check (cardinality(priorities) <= 10 and octet_length(priorities::text) <= 4000),
  add constraint profile_map_settings_shape check (jsonb_typeof(map_settings) = 'object' and octet_length(map_settings::text) <= 4000);

alter table public.categories add constraint category_text_size check (char_length(description) <= 5000);
alter table public.goals
  add constraint goal_text_size check (char_length(description) <= 5000 and char_length(motivation) <= 5000 and char_length(unit) <= 40),
  add constraint goal_target_size check (target_value <= 1e9);
alter table public.milestones add constraint milestone_text_size check (char_length(description) <= 5000);
alter table public.tasks add constraint task_text_size check (char_length(description) <= 5000);
alter table public.habits
  add constraint habit_text_size check (char_length(description) <= 5000 and char_length(unit) <= 40),
  add constraint habit_target_size check (target_value <= 1e9),
  add constraint habit_reminder_is_a_time check (reminder_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
alter table public.habit_logs add constraint habit_log_size check (char_length(note) <= 500 and value <= 1e9);
alter table public.progress_logs
  add constraint progress_log_size check (char_length(note) <= 500 and abs(amount) <= 1e9),
  add constraint progress_time_fits_a_day check (kind <> 'time' or (amount > 0 and amount <= 1440));
alter table public.reflections add constraint reflection_text_size
  check (char_length(built) <= 5000 and char_length(learned) <= 5000 and char_length(next) <= 5000);
alter table public.activity add constraint activity_text_size check (char_length(title) <= 400 and char_length(type) <= 40);
alter table public.achievement_unlocks add constraint unlock_text_size
  check (key ~ '^[a-z0-9_]{1,60}$' and char_length(evidence) <= 1000);

-- Reflections -----------------------------------------------------------------
-- A note can now stand alone or belong to a goal, sits on a date, and may answer a prompt.
-- The monthly review keeps its own table, because it is one fixed form per month.

alter table public.notes
  alter column goal_id drop not null,
  add column note_date date,
  add column prompt text not null default '' check (char_length(prompt) <= 200),
  add column updated_at timestamptz not null default now();
update public.notes n set note_date = (n.created_at at time zone p.timezone)::date
  from public.profiles p where p.id = n.user_id;
alter table public.notes alter column note_date set not null;
create index on public.notes (user_id, note_date desc);
create trigger touch before update on public.notes for each row execute function public.touch_updated_at();

-- Year-wide reads by date, for analytics and the year-end report.
create index on public.habit_logs (user_id, log_date);
create index on public.progress_logs (user_id, log_date);

-- Future integrations ---------------------------------------------------------
-- Structure only: no provider is connected and the app does not show these tables. See docs/integrations.md.
-- People can see and remove their own connections. Only server code may create or change them, and access
-- tokens must never be stored here, because these rows can be read from the browser.

create table public.integrations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null check (provider ~ '^[a-z0-9_]{2,40}$'),
  external_account_id text not null check (char_length(external_account_id) between 1 and 200),
  account_label text not null default '' check (char_length(account_label) <= 200),
  scopes text[] not null default '{}',
  status text not null default 'connected' check (status in ('connected', 'needs_attention')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  unique (user_id, provider, external_account_id)
);
create trigger touch before update on public.integrations for each row execute function public.touch_updated_at();

create table public.integration_syncs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  integration_id uuid not null,
  status text not null default 'running' check (status in ('running', 'succeeded', 'failed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  records_imported integer not null default 0 check (records_imported >= 0),
  error_message text check (char_length(error_message) <= 1000),
  foreign key (user_id, integration_id) references public.integrations (user_id, id) on delete cascade,
  check ((status = 'running') = (finished_at is null)),
  check (finished_at >= started_at)
);
create index on public.integration_syncs (user_id, integration_id, started_at desc);

-- Where a record came from. Null means entered by hand. Disconnecting keeps the record.
do $$
declare t text;
begin
  foreach t in array array['habit_logs', 'progress_logs'] loop
    execute format('alter table public.%I add column integration_id uuid, add column external_id text check (char_length(external_id) <= 200),
      add foreign key (user_id, integration_id) references public.integrations (user_id, id) on delete set null (integration_id),
      add check (integration_id is null or external_id is not null)', t);
    -- Importing the same record twice can't double-count it.
    execute format('create unique index on public.%I (integration_id, external_id) where integration_id is not null', t);
  end loop;
  foreach t in array array['integrations', 'integration_syncs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "read own rows" on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
  end loop;
end $$;
grant delete on public.integrations to authenticated;
create policy "disconnect own" on public.integrations for delete to authenticated using (user_id = (select auth.uid()));
