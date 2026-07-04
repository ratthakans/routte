-- =====================================================================
-- ROUTTE Passport — Phase 2: events / meetups (badge-gated)
--   * events hosted by a community (or global), with badge gating +
--     capacity; visibility = who can see, required_badges = who can RSVP
--   * rsvp_event / cancel_rsvp RPCs (eligibility via effective_badges)
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.events (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id    uuid REFERENCES public.communities(id) ON DELETE CASCADE,   -- null = global
  poi_id          uuid REFERENCES public.pois(id) ON DELETE SET NULL,         -- optional venue
  title           text NOT NULL,
  description     text,
  starts_at       timestamptz NOT NULL,
  location_text   text,
  capacity        int,                                   -- null = unlimited
  required_badges uuid[] NOT NULL DEFAULT '{}',          -- empty = open to all
  price           int NOT NULL DEFAULT 0,                -- 0 = free
  status          text NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','cancelled')),
  created_by      uuid,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_events_upcoming ON public.events(starts_at) WHERE status = 'published';
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Events readable" ON public.events;
CREATE POLICY "Events readable" ON public.events
  FOR SELECT TO authenticated
  USING (status = 'published' OR has_role(auth.uid(), 'admin'::app_role));
DROP POLICY IF EXISTS "Admins manage events" ON public.events;
CREATE POLICY "Admins manage events" ON public.events
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE TABLE IF NOT EXISTS public.event_rsvps (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id   uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status     text NOT NULL DEFAULT 'going' CHECK (status IN ('going','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_event_rsvps_event ON public.event_rsvps(event_id) WHERE status = 'going';
ALTER TABLE public.event_rsvps ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "RSVPs readable" ON public.event_rsvps;
CREATE POLICY "RSVPs readable" ON public.event_rsvps
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR has_role(auth.uid(), 'admin'::app_role));
-- writes via RPC only

-- ---------- seed a few events ----------
DO $$
DECLARE c_dnt uuid; c_cnx uuid; b_nomad uuid;
BEGIN
  SELECT id INTO c_dnt FROM public.communities WHERE slug = 'dnt';
  SELECT id INTO c_cnx FROM public.communities WHERE slug = 'cnx';
  SELECT id INTO b_nomad FROM public.badges WHERE source = 'tier' AND tier = 'nomad';

  IF NOT EXISTS (SELECT 1 FROM public.events WHERE title = 'Sunset Nomad Meetup') THEN
    INSERT INTO public.events(community_id, title, description, starts_at, location_text, capacity, required_badges, price)
    VALUES (c_dnt, 'Sunset Nomad Meetup',
            'Drinks and intros at a rooftop bar. Open to everyone in the community.',
            now() + interval '5 days', 'Nimman, Chiang Mai', 40, '{}'::uuid[], 0);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.events WHERE title = 'Founders Dinner (Nomad only)') THEN
    INSERT INTO public.events(community_id, title, description, starts_at, location_text, capacity, required_badges, price)
    VALUES (c_dnt, 'Founders Dinner (Nomad only)',
            'An intimate dinner for Nomad Passport members — founders and long-haul nomads.',
            now() + interval '9 days', 'Old City, Chiang Mai', 20, ARRAY[b_nomad], 350);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.events WHERE title = 'Chiang Mai Coffee Crawl') THEN
    INSERT INTO public.events(community_id, title, description, starts_at, location_text, capacity, required_badges, price)
    VALUES (c_cnx, 'Chiang Mai Coffee Crawl',
            'Three specialty cafés in one morning. Work-friendly, laptop optional.',
            now() + interval '3 days', 'Santitham, Chiang Mai', 15, '{}'::uuid[], 0);
  END IF;
END $$;

-- ---------- rsvp_event ----------
CREATE OR REPLACE FUNCTION public.rsvp_event(p_event_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE ev public.events%ROWTYPE; v_badges uuid[]; v_count int;
BEGIN
  IF auth.uid() IS NULL THEN RETURN jsonb_build_object('ok', false, 'reason', 'unauthenticated'); END IF;

  SELECT * INTO ev FROM public.events WHERE id = p_event_id AND status = 'published';
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'not_found'); END IF;

  IF cardinality(ev.required_badges) > 0 THEN
    v_badges := public.effective_badges(auth.uid());
    IF NOT (ev.required_badges && v_badges) THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'locked');
    END IF;
  END IF;

  IF ev.capacity IS NOT NULL THEN
    SELECT count(*) INTO v_count FROM public.event_rsvps
      WHERE event_id = p_event_id AND status = 'going' AND user_id <> auth.uid();
    IF v_count >= ev.capacity THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'full');
    END IF;
  END IF;

  INSERT INTO public.event_rsvps(event_id, user_id, status)
    VALUES (p_event_id, auth.uid(), 'going')
    ON CONFLICT (event_id, user_id) DO UPDATE SET status = 'going';

  RETURN jsonb_build_object('ok', true, 'price', ev.price);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.rsvp_event(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rsvp_event(uuid) TO authenticated;

-- ---------- cancel_rsvp ----------
CREATE OR REPLACE FUNCTION public.cancel_rsvp(p_event_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN jsonb_build_object('ok', false, 'reason', 'unauthenticated'); END IF;
  UPDATE public.event_rsvps SET status = 'cancelled'
    WHERE event_id = p_event_id AND user_id = auth.uid();
  RETURN jsonb_build_object('ok', true);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.cancel_rsvp(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_rsvp(uuid) TO authenticated;
