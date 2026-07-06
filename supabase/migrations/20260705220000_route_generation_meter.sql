-- Meter free-tier route generations (stop the unmetered COGS furnace).
-- One row per fresh (cache-miss) AI generation; generate-route counts the
-- caller's rows this month and blocks free users over the limit.
create table if not exists public.route_generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_route_gen_user_created
  on public.route_generations (user_id, created_at desc);

-- RLS on, no policies → no client access; the edge function uses service role.
alter table public.route_generations enable row level security;
