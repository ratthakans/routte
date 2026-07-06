-- Sprint B — realtime redemption feedback. The moment a merchant confirms,
-- the member should feel it (celebration) instead of a silent DB change.
-- RLS already lets a member SELECT their own redemptions, so realtime will
-- only stream their own rows. FULL replica identity so UPDATE payloads carry
-- user_id for client-side filtering.

alter table public.redemptions replica identity full;

do $$
begin
  alter publication supabase_realtime add table public.redemptions;
exception when duplicate_object then null;
end;
$$;
