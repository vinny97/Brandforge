-- Tighter conversion preferences: main goal + free-text notes.
alter table public.workspace_onboarding
  add column if not exists main_goal_preference text,
  add column if not exists notes_preference text;
