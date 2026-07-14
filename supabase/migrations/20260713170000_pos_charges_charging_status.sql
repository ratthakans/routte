-- confirm-charge now atomically claims a pending row (pending → charging) before
-- calling Stripe, so a concurrent decline from another device can't leave the
-- row 'declined' while the card was actually charged. Allow the transient
-- 'charging' status. DEPLOY ORDER: apply this migration BEFORE deploying the new
-- confirm-charge function, or the claim UPDATE is rejected and no charge can
-- complete.
alter table public.pos_charges drop constraint if exists pos_charges_status_check;
alter table public.pos_charges add constraint pos_charges_status_check
  check (status = any (array['pending'::text, 'charging'::text, 'succeeded'::text, 'failed'::text, 'refunded'::text, 'declined'::text]));
