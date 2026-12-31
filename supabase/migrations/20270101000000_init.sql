-- 2027: The Year Under Construction. Initial schema.
-- Every row belongs to one user. Child rows reference (user_id, parent_id), so a
-- record can never be attached to another user's record, even with a guessed id.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  timezone text not null default 'UTC',
  week_starts_on smallint not null default 1 check (week_starts_on in (0, 1, 6)),
  priorities text[] not null default '{}',
  default_progress_type text not null default 'milestones'
    check (default_progress_type in ('numeric','percentage','milestones','checklist','time','habits')),
  onboarded_at timestamptz,
  map_settings jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  description text not null default '',
  color text not null default '#D52B26' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  map_x double precision, map_y double precision,
  map_collapsed boolean not null default false,
  map_linked boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id)
);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category_id uuid,
  parent_goal_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  description text not null default '',
  motivation text not null default '',
  color text check (color ~ '^#[0-9A-Fa-f]{6}$'),
  start_date date,
  target_date date,
  priority text not null default 'medium' check (priority in ('low','medium','high')),
  status text not null default 'not_started'
    check (status in ('not_started','in_progress','on_hold','completed','archived')),
  progress_type text not null default 'milestones'
    check (progress_type in ('numeric','percentage','milestones','checklist','time','habits')),
  target_value numeric check (target_value > 0),
  unit text not null default '',
  completed_on date,
  map_x double precision, map_y double precision,
  map_collapsed boolean not null default false,
  map_linked boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  foreign key (user_id, category_id) references public.categories (user_id, id) on delete set null (category_id),
  foreign key (user_id, parent_goal_id) references public.goals (user_id, id) on delete set null (parent_goal_id),
  check (num_nonnulls(category_id, parent_goal_id) <= 1),
  check (parent_goal_id <> id),
  check (target_date >= start_date)
);

create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid,
  kind text not null default 'milestone' check (kind in ('milestone','project')),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  description text not null default '',
  color text check (color ~ '^#[0-9A-Fa-f]{6}$'),
  priority text not null default 'medium' check (priority in ('low','medium','high')),
  target_date date,
  completed_on date,
  map_x double precision, map_y double precision,
  map_collapsed boolean not null default false,
  map_linked boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  foreign key (user_id, goal_id) references public.goals (user_id, id) on delete cascade
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid,
  milestone_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  description text not null default '',
  color text check (color ~ '^#[0-9A-Fa-f]{6}$'),
  priority text not null default 'medium' check (priority in ('low','medium','high')),
  due_date date,
  completed_on date,
  map_x double precision, map_y double precision,
  map_collapsed boolean not null default false,
  map_linked boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  foreign key (user_id, goal_id) references public.goals (user_id, id) on delete cascade,
  foreign key (user_id, milestone_id) references public.milestones (user_id, id) on delete cascade,
  check (num_nonnulls(goal_id, milestone_id) <= 1)
);

create table public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid,
  milestone_id uuid,
  name text not null check (char_length(btrim(name)) between 1 and 160),
  description text not null default '',
  color text check (color ~ '^#[0-9A-Fa-f]{6}$'),
  status text not null default 'active' check (status in ('active','paused','archived')),
  tracking_method text not null default 'check' check (tracking_method in ('check','number','duration')),
  target_value numeric check (target_value > 0),
  unit text not null default '',
  start_date date not null,
  end_date date,
  reminder_time text check (reminder_time ~ '^[0-2][0-9]:[0-5][0-9]$'),
  map_x double precision, map_y double precision,
  map_collapsed boolean not null default false,
  map_linked boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  -- Deleting a goal keeps the habit and its history.
  foreign key (user_id, goal_id) references public.goals (user_id, id) on delete set null (goal_id),
  foreign key (user_id, milestone_id) references public.milestones (user_id, id) on delete set null (milestone_id),
  check (num_nonnulls(goal_id, milestone_id) <= 1),
  check (end_date >= start_date)
);

create table public.habit_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  habit_id uuid not null,
  effective_from date not null,
  frequency text not null check (frequency in ('daily','weekdays','weekly_target','interval')),
  weekdays smallint[] not null default '{}' check (weekdays <@ array[0,1,2,3,4,5,6]::smallint[]),
  times_per_week smallint check (times_per_week between 1 and 7),
  interval_days smallint check (interval_days between 2 and 90),
  created_at timestamptz not null default now(),
  unique (habit_id, effective_from),
  foreign key (user_id, habit_id) references public.habits (user_id, id) on delete cascade,
  check (frequency <> 'weekdays' or cardinality(weekdays) > 0),
  check (frequency <> 'weekly_target' or times_per_week is not null),
  check (frequency <> 'interval' or interval_days is not null)
);

create table public.habit_pauses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  habit_id uuid not null,
  start_date date not null,
  end_date date,
  foreign key (user_id, habit_id) references public.habits (user_id, id) on delete cascade,
  check (end_date >= start_date)
);
create unique index one_open_pause_per_habit on public.habit_pauses (habit_id) where end_date is null;

create table public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  habit_id uuid not null,
  log_date date not null,
  completed boolean not null default true,
  value numeric check (value >= 0),
  note text not null default '',
  created_at timestamptz not null default now(),
  unique (habit_id, log_date),
  foreign key (user_id, habit_id) references public.habits (user_id, id) on delete cascade
);

create table public.progress_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid not null,
  kind text not null check (kind in ('numeric','percentage','time')),
  log_date date not null,
  amount numeric not null,
  note text not null default '',
  created_at timestamptz not null default now(),
  foreign key (user_id, goal_id) references public.goals (user_id, id) on delete cascade,
  check (kind <> 'percentage' or amount between 0 and 100)
);

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid not null,
  body text not null check (char_length(btrim(body)) between 1 and 5000),
  created_at timestamptz not null default now(),
  foreign key (user_id, goal_id) references public.goals (user_id, id) on delete cascade
);

create table public.activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type text not null,
  goal_id uuid,
  title text not null,
  event_date date not null,
  created_at timestamptz not null default now(),
  foreign key (user_id, goal_id) references public.goals (user_id, id) on delete set null (goal_id)
);

create table public.achievement_unlocks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null,
  unlocked_on date not null,
  evidence text not null default '',
  created_at timestamptz not null default now(),
  unique (user_id, key)
);

-- "Related" lines on the Year Map. These never affect the hierarchy.
create table public.map_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source_type text not null check (source_type in ('category','goal','milestone','task','habit')),
  source_id uuid not null,
  target_type text not null check (target_type in ('category','goal','milestone','task','habit')),
  target_id uuid not null,
  created_at timestamptz not null default now(),
  check (source_id <> target_id)
);
-- One link per pair, whichever way round it was drawn.
create unique index one_link_per_pair on public.map_links
  (user_id, least(source_id, target_id), greatest(source_id, target_id));

create table public.reflections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month text not null check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  built text not null default '',
  learned text not null default '',
  next text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, month)
);

create index on public.goals (user_id, category_id);
create index on public.goals (user_id, parent_goal_id);
create index on public.milestones (user_id, goal_id);
create index on public.tasks (user_id, goal_id);
create index on public.tasks (user_id, milestone_id);
create index on public.habits (user_id, goal_id);
create index on public.habits (user_id, milestone_id);
create index on public.habit_schedules (user_id, habit_id);
create index on public.habit_pauses (user_id, habit_id);
create index on public.habit_logs (user_id, habit_id);
create index on public.progress_logs (user_id, goal_id);
create index on public.notes (user_id, goal_id);
create index on public.activity (user_id, created_at desc);
create index on public.activity (user_id, goal_id);

-- Triggers -----------------------------------------------------------------

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- A goal can't sit underneath one of its own descendants.
create function public.prevent_goal_cycle() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.parent_goal_id is not null and exists (
    with recursive up as (
      select g.id, g.parent_goal_id from public.goals g where g.id = new.parent_goal_id
      union
      select g.id, g.parent_goal_id from public.goals g join up on g.id = up.parent_goal_id
    )
    select 1 from up where up.id = new.id
  ) then
    raise exception 'A goal cannot be placed under one of its own sub-goals' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger goals_no_cycle before insert or update of parent_goal_id on public.goals
  for each row execute function public.prevent_goal_cycle();

create function public.remove_map_links() returns trigger
language plpgsql set search_path = '' as $$
begin
  delete from public.map_links where user_id = old.user_id and (source_id = old.id or target_id = old.id);
  return old;
end $$;

-- Create the profile as soon as someone signs up.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 80));
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

do $$
declare t text;
begin
  foreach t in array array['profiles','categories','goals','milestones','tasks','habits','reflections'] loop
    execute format('create trigger touch before update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
  foreach t in array array['categories','goals','milestones','tasks','habits'] loop
    execute format('create trigger drop_links after delete on public.%I for each row execute function public.remove_map_links()', t);
  end loop;
end $$;

-- Row Level Security ---------------------------------------------------------

alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select, update on public.profiles to authenticated;
create policy "read own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['categories','goals','milestones','tasks','habits','habit_schedules','habit_pauses',
    'habit_logs','progress_logs','notes','activity','achievement_unlocks','map_links','reflections'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "own rows" on public.%I for all to authenticated
      using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;
