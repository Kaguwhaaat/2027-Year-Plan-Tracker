-- The three colours of someone's own scheme: main, accent and background, as "d52b26-e9b83f-f2ebdd".
-- Empty until they make one. Kept when they switch to a ready-made scheme, so they can come back to it.
alter table public.profiles
  add column theme_custom text check (theme_custom ~ '^[0-9a-f]{6}(-[0-9a-f]{6}){2}$');
