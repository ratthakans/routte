-- Sprint C — merchant notifications groundwork. review_deal now returns the
-- merchant's email + deal/venue so the admin client can fire an approval email
-- (via the send-email edge fn). Behaviour is otherwise unchanged.

create or replace function public.review_deal(p_deal_id uuid, p_action text, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_new text; v_email text; v_title text; v_venue text; v_by uuid;
begin
  if not has_role(auth.uid(), 'admin'::app_role) then
    return jsonb_build_object('ok', false, 'reason', 'forbidden');
  end if;
  v_new := case p_action
    when 'approve' then 'published'
    when 'reject'  then 'rejected'
    when 'pause'   then 'paused'
    when 'unpause' then 'published'
    else null end;
  if v_new is null then
    return jsonb_build_object('ok', false, 'reason', 'bad_action');
  end if;

  update public.deals
     set status = v_new, admin_note = p_reason, reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_deal_id
   returning created_by, title into v_by, v_title;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  select u.email into v_email from auth.users u where u.id = v_by;
  select p.name into v_venue from public.deals d join public.pois p on p.id = d.poi_id where d.id = p_deal_id;

  return jsonb_build_object('ok', true, 'status', v_new,
    'email', v_email, 'title', coalesce(v_title, 'your perk'), 'venue', v_venue);
end;
$$;
revoke execute on function public.review_deal(uuid, text, text) from public, anon;
grant execute on function public.review_deal(uuid, text, text) to authenticated;
