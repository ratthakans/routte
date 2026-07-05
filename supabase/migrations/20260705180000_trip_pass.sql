-- Trip Pass + annual billing support.
-- A Trip Pass is a one-time purchase that grants Routter (nomad) perks for a
-- fixed window — ideal for mass travelers who don't want a subscription.
-- We reuse user_subscriptions with an expiry: tier='nomad', expires_at set.

alter table public.user_subscriptions
  add column if not exists expires_at timestamptz;

comment on column public.user_subscriptions.expires_at is
  'For time-limited grants (Trip Pass). NULL = no expiry (ongoing subscription).';
