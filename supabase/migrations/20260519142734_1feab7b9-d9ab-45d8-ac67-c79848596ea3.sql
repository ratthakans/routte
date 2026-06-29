ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS has_completed_onboarding boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS interests text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS mood text,
  ADD COLUMN IF NOT EXISTS transport text NOT NULL DEFAULT 'walk',
  ADD COLUMN IF NOT EXISTS daypart text NOT NULL DEFAULT 'morning';