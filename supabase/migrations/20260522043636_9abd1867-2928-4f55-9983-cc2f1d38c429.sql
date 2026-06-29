ALTER TABLE public.saved_routes
  ADD COLUMN IF NOT EXISTS is_public boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_saved_routes_public_saved
  ON public.saved_routes (is_public, saved_at DESC)
  WHERE is_public = true;

DROP POLICY IF EXISTS "Public routes are viewable by everyone" ON public.saved_routes;
CREATE POLICY "Public routes are viewable by everyone"
ON public.saved_routes
FOR SELECT
USING (is_public = true);

CREATE OR REPLACE FUNCTION public.get_routes_today_count()
RETURNS integer
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE((
    SELECT count(*)::int FROM public.trip_feedback
    WHERE created_at >= date_trunc('day', now())
  ), 0)
  + COALESCE((
    SELECT count(*)::int FROM public.saved_routes
    WHERE saved_at >= date_trunc('day', now())
  ), 0);
$$;

CREATE OR REPLACE FUNCTION public.get_recent_public_routes(_limit integer DEFAULT 12)
RETURNS TABLE(
  id uuid,
  name text,
  city text,
  payload jsonb,
  saved_at timestamptz,
  user_id uuid,
  display_name text,
  avatar_url text
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT
    r.id, r.name, r.city, r.payload, r.saved_at, r.user_id,
    p.display_name, p.avatar_url
  FROM public.saved_routes r
  LEFT JOIN public.profiles p ON p.user_id = r.user_id
  WHERE r.is_public = true
  ORDER BY r.saved_at DESC
  LIMIT GREATEST(1, LEAST(_limit, 50));
$$;