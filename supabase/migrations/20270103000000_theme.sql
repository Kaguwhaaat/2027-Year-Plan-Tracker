-- The look each person picks: light, dark or following their device, and a colour scheme.
-- Schemes are checked for shape, not by name, so adding one doesn't need a migration. The app falls back if it doesn't know one.
alter table public.profiles
  add column theme_mode text not null default 'light' check (theme_mode in ('light', 'dark', 'auto')),
  add column theme_scheme text not null default 'construction' check (theme_scheme ~ '^[a-z]{1,30}$');
