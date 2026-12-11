-- B4: let invitees see the private group's title and inviter context before joining.
-- conversations itself stays members-only under RLS; expose only each caller's own pending invites.
create or replace function public.my_pending_group_invites()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', i.id,
        'conversation_id', i.conversation_id,
        'inviter_id', i.inviter_id,
        'created_at', i.created_at,
        'title', c.title,
        'inviter_name', p.full_name
      ) order by i.created_at desc
    ),
    '[]'::jsonb
  )
  from public.group_invites i
  join public.conversations c on c.id = i.conversation_id
  left join public.profiles p on p.id = i.inviter_id
  where i.invitee_id = auth.uid()
    and i.status = 'pending';
$$;

revoke execute on function public.my_pending_group_invites() from public, anon;
grant execute on function public.my_pending_group_invites() to authenticated;
