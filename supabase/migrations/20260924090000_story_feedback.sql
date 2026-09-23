-- "Does this match what you found?" — the traveller's side of the truth loop.
--
-- Every stop carries a reason (the why line) and, once curated, a story. The
-- people best placed to say whether they are true are the ones standing
-- there. A "no" lands in the admin Stories queue so a curator can fix it.
-- One answer per traveller per place; changing your mind updates it.

create table if not exists public.story_feedback (
  id         uuid primary key default gen_random_uuid(),
  poi_key    text not null check (char_length(poi_key) <= 200),   -- 'db:<uuid>' or 'gp:<place_id>'
  poi_id     uuid references public.pois(id) on delete cascade,  -- set for catalog places
  user_id    uuid not null default auth.uid(),
  matched    boolean not null,
  note       text check (note is null or char_length(note) <= 280),
  why_text   text check (why_text is null or char_length(why_text) <= 400),
  story_text text check (story_text is null or char_length(story_text) <= 1300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, poi_key)
);
create index if not exists idx_story_feedback_poi on public.story_feedback (poi_key, matched, created_at desc);

alter table public.story_feedback enable row level security;

drop policy if exists "Travellers write their own answer" on public.story_feedback;
create policy "Travellers write their own answer" on public.story_feedback
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "Travellers change their own answer" on public.story_feedback;
create policy "Travellers change their own answer" on public.story_feedback
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "Travellers read their own answers" on public.story_feedback;
create policy "Travellers read their own answers" on public.story_feedback
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "Admins read all answers" on public.story_feedback;
create policy "Admins read all answers" on public.story_feedback
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));
