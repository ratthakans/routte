ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS pace text,
  ADD COLUMN IF NOT EXISTS time_of_day text,
  ADD COLUMN IF NOT EXISTS social_mode text,
  ADD COLUMN IF NOT EXISTS food_role text,
  ADD COLUMN IF NOT EXISTS discovery text;