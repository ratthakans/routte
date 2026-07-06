-- Sprint 1: perf + launch-readiness RPCs.

-- (Perf) event going-counts in one call instead of pulling every RSVP row to
-- the client and counting in JS.
create or replace function public.event_going_counts()
 returns table(event_id uuid, going bigint)
 language sql stable security definer set search_path = public as $$
  select event_id, count(*)::bigint
  from public.event_rsvps where status = 'going'
  group by event_id;
$$;
grant execute on function public.event_going_counts() to authenticated;

-- (Launch) account deletion — required by the App Store. Removes the caller's
-- auth user; public rows FK'd to auth.users with ON DELETE CASCADE go with it.
create or replace function public.delete_account()
 returns void
 language plpgsql security definer set search_path = public, auth as $$
begin
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_account() from anon;
grant execute on function public.delete_account() to authenticated;

-- (Launch) push cleanup on logout — drop this account's device tokens so a
-- shared/next device stops receiving the previous user's notifications.
create or replace function public.unregister_my_push_tokens()
 returns void
 language sql security definer set search_path = public as $$
  delete from public.device_tokens where user_id = auth.uid();
$$;
grant execute on function public.unregister_my_push_tokens() to authenticated;
