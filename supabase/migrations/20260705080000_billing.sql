-- =====================================================================
-- ROUTTE Passport — Phase 3: billing event log (webhook idempotency)
-- Subscriptions themselves live in user_subscriptions (already exists);
-- the Stripe webhook (service role) upserts tier there. This table just
-- dedupes webhook deliveries so a tier is never applied twice.
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.billing_events (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider   text NOT NULL,
  event_id   text NOT NULL,
  type       text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, event_id)
);
ALTER TABLE public.billing_events ENABLE ROW LEVEL SECURITY;
-- no policies: service-role only (webhook). Admins can read via has_role.
DROP POLICY IF EXISTS "Admins read billing events" ON public.billing_events;
CREATE POLICY "Admins read billing events" ON public.billing_events
  FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
