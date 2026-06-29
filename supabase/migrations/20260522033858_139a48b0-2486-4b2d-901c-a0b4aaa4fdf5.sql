
CREATE TABLE IF NOT EXISTS public.poi_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poi_id uuid NOT NULL,
  requester_id uuid NOT NULL,
  business_name text NOT NULL,
  contact_email text NOT NULL,
  contact_phone text,
  proof_url text,
  message text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  admin_note text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_poi_claims_poi ON public.poi_claims(poi_id);
CREATE INDEX IF NOT EXISTS idx_poi_claims_requester ON public.poi_claims(requester_id);
CREATE INDEX IF NOT EXISTS idx_poi_claims_status ON public.poi_claims(status);

CREATE UNIQUE INDEX IF NOT EXISTS uq_poi_claims_pending
  ON public.poi_claims(poi_id, requester_id) WHERE status = 'pending';

ALTER TABLE public.poi_claims ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users insert own claims" ON public.poi_claims
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = requester_id);

CREATE POLICY "Users view own claims" ON public.poi_claims
  FOR SELECT TO authenticated USING (auth.uid() = requester_id);

CREATE POLICY "Admins view all claims" ON public.poi_claims
  FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins update claims" ON public.poi_claims
  FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins delete claims" ON public.poi_claims
  FOR DELETE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER trg_poi_claims_updated_at
  BEFORE UPDATE ON public.poi_claims
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.approve_poi_claim(_claim_id uuid, _note text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  c public.poi_claims%ROWTYPE;
BEGIN
  IF NOT has_role(auth.uid(), 'admin'::app_role) THEN
    RETURN jsonb_build_object('error','forbidden');
  END IF;

  SELECT * INTO c FROM public.poi_claims WHERE id = _claim_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('error','not_found');
  END IF;

  UPDATE public.poi_claims
  SET status = 'approved', admin_note = _note,
      reviewed_by = auth.uid(), reviewed_at = now()
  WHERE id = _claim_id;

  UPDATE public.pois
  SET claimed_by = c.requester_id, verified = true, updated_at = now()
  WHERE id = c.poi_id;

  UPDATE public.poi_claims
  SET status = 'rejected',
      admin_note = COALESCE(admin_note, 'Auto-rejected: another claim approved'),
      reviewed_by = auth.uid(), reviewed_at = now()
  WHERE poi_id = c.poi_id AND status = 'pending' AND id <> _claim_id;

  RETURN jsonb_build_object('ok', true, 'poi_id', c.poi_id, 'requester_id', c.requester_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_poi_claim(_claim_id uuid, _note text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT has_role(auth.uid(), 'admin'::app_role) THEN
    RETURN jsonb_build_object('error','forbidden');
  END IF;

  UPDATE public.poi_claims
  SET status = 'rejected', admin_note = _note,
      reviewed_by = auth.uid(), reviewed_at = now()
  WHERE id = _claim_id;

  RETURN jsonb_build_object('ok', true);
END;
$$;
