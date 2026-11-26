-- Padel League Manager: initial Supabase schema
-- Apply in Supabase SQL Editor. Review RLS policies before public launch.

create extension if not exists pgcrypto;

create table if not exists public.tournaments (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  team_count integer not null check (team_count >= 2),
  court_count integer not null check (court_count >= 1),
  games_to_win integer not null default 4 check (games_to_win >= 1),
  status text not null default 'setup' check (status in ('setup','active','paused','completed')),
  admin_user_id uuid references auth.users(id) on delete set null,
  public_slug text unique not null default encode(gen_random_bytes(8), 'hex'),
  created_at timestamptz not null default now()
);

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  team_number integer not null,
  name text not null,
  player_one text,
  player_two text,
  created_at timestamptz not null default now(),
  unique(tournament_id, team_number)
);

create table if not exists public.courts (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  court_number integer not null,
  unique(tournament_id, court_number)
);

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  round_number integer not null,
  match_number integer not null,
  team_one_id uuid not null references public.teams(id),
  team_two_id uuid not null references public.teams(id),
  court_id uuid references public.courts(id),
  status text not null default 'queued' check (status in ('queued','live','completed','cancelled')),
  score_one integer,
  score_two integer,
  winner_team_id uuid references public.teams(id),
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  check (team_one_id <> team_two_id),
  unique(tournament_id, match_number)
);

create index if not exists idx_teams_tournament on public.teams(tournament_id);
create index if not exists idx_matches_tournament_status on public.matches(tournament_id, status);
create index if not exists idx_matches_round on public.matches(tournament_id, round_number);

alter table public.tournaments enable row level security;
alter table public.teams enable row level security;
alter table public.courts enable row level security;
alter table public.matches enable row level security;

-- Public read access for shareable tournament pages.
create policy "Public can read tournaments"
on public.tournaments for select using (true);
create policy "Public can read teams"
on public.teams for select using (true);
create policy "Public can read courts"
on public.courts for select using (true);
create policy "Public can read matches"
on public.matches for select using (true);

-- Authenticated tournament creator can manage their tournament.
create policy "Admins manage own tournaments"
on public.tournaments for all
using (auth.uid() = admin_user_id)
with check (auth.uid() = admin_user_id);

create policy "Admins manage teams in own tournaments"
on public.teams for all
using (exists (
  select 1 from public.tournaments t
  where t.id = tournament_id and t.admin_user_id = auth.uid()
))
with check (exists (
  select 1 from public.tournaments t
  where t.id = tournament_id and t.admin_user_id = auth.uid()
));

create policy "Admins manage courts in own tournaments"
on public.courts for all
using (exists (
  select 1 from public.tournaments t
  where t.id = tournament_id and t.admin_user_id = auth.uid()
))
with check (exists (
  select 1 from public.tournaments t
  where t.id = tournament_id and t.admin_user_id = auth.uid()
));

create policy "Admins manage matches in own tournaments"
on public.matches for all
using (exists (
  select 1 from public.tournaments t
  where t.id = tournament_id and t.admin_user_id = auth.uid()
))
with check (exists (
  select 1 from public.tournaments t
  where t.id = tournament_id and t.admin_user_id = auth.uid()
));

-- NOTE:
-- The initial public-read policies are suitable for shareable fixtures.
-- Do NOT add public write policies. Team editing should be implemented through
-- a server-side Edge Function validating a team-specific access token.
-- Match result validation and automatic court assignment should also run
-- server-side in a transaction to avoid race conditions.
