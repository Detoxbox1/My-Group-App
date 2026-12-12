-- B5 security hardening: cap outgoing and incoming call attempts per rolling hour.
create or replace function public.start_call(p_conversation_id uuid, p_callee_id uuid, p_mode text)
returns public.call_sessions language plpgsql security definer set search_path = public as $$
declare v_call public.call_sessions%rowtype; v_outgoing int; v_incoming int;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_mode not in ('voice', 'video') then raise exception 'bad_call_mode'; end if;
  if p_callee_id = auth.uid() then raise exception 'cannot_call_self'; end if;
  if not exists (
    select 1 from public.conversations c
    join public.conversation_participants a on a.conversation_id = c.id and a.user_id = auth.uid()
    join public.conversation_participants b on b.conversation_id = c.id and b.user_id = p_callee_id
    where c.id = p_conversation_id and c.type = 'private'
  ) then raise exception 'not_a_private_chat_between_participants'; end if;
  select count(*)::int into v_outgoing from public.call_sessions
    where caller_id = auth.uid() and created_at > now() - interval '1 hour';
  if v_outgoing >= 20 then raise exception 'call_rate_limited'; end if;
  select count(*)::int into v_incoming from public.call_sessions
    where callee_id = p_callee_id and created_at > now() - interval '1 hour';
  if v_incoming >= 30 then raise exception 'recipient_call_rate_limited'; end if;
  if exists (
    select 1 from public.call_sessions s
    where s.status in ('ringing', 'accepted')
      and (s.caller_id in (auth.uid(), p_callee_id) or s.callee_id in (auth.uid(), p_callee_id))
  ) then raise exception 'call_busy'; end if;
  insert into public.call_sessions(conversation_id, caller_id, callee_id, mode)
    values (p_conversation_id, auth.uid(), p_callee_id, p_mode)
    returning * into v_call;
  return v_call;
end $$;
revoke execute on function public.start_call(uuid, uuid, text) from public, anon;
grant execute on function public.start_call(uuid, uuid, text) to authenticated;
