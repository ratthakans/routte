-- Launch-night emails. /launch promises "we'll confirm your seat by email";
-- these columns record what has gone out so the launch-email function sends
-- each message exactly once, and can catch up on everyone registered before
-- email was switched on (RESEND_API_KEY + RESEND_FROM on the edge functions).
begin;
alter table public.launch_registrations
  add column if not exists received_email_at timestamptz,
  add column if not exists confirmed_email_at timestamptz,
  add column if not exists email_error text check (email_error is null or char_length(email_error) <= 300);
commit;
