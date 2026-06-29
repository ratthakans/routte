
CREATE OR REPLACE FUNCTION public.bump_vibe_perf(
  _vibe_type text,
  _daypart text,
  _persona text,
  _taps integer DEFAULT 0,
  _impressions integer DEFAULT 0
)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  INSERT INTO public.vibe_performance (vibe_type, daypart, persona, taps, impressions)
  VALUES (_vibe_type, _daypart, _persona, GREATEST(_taps, 0), GREATEST(_impressions, 0))
  ON CONFLICT (vibe_type, daypart, persona)
  DO UPDATE SET
    taps = vibe_performance.taps + EXCLUDED.taps,
    impressions = vibe_performance.impressions + EXCLUDED.impressions,
    updated_at = now();
$$;
