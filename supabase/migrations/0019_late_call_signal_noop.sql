-- B5: ICE gathering may finish a fraction of a second after hangup. Make late
-- trickle signals an idempotent no-op instead of a noisy client-visible 400.
create or replace function public.send_call_signal(p_call_id uuid, p_recipient_id uuid, p_kind text, p_payload jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare v public.call_sessions%rowtype; v_id bigint;
begin
  select * into v from public.call_sessions where id = p_call_id;
  if not found then raise exception 'call_not_found'; end if;
  if auth.uid() not in (v.caller_id, v.callee_id) then raise exception 'call_party_only'; end if;
  if p_recipient_id <> (case when auth.uid() = v.caller_id then v.callee_id else v.caller_id end) then
    raise exception 'bad_signal_recipient';
  end if;
  if p_kind not in ('offer', 'answer', 'ice') then raise exception 'bad_signal_kind'; end if;
  if v.status not in ('ringing', 'accepted') then return null; end if;
  insert into public.call_signals(call_id, sender_id, recipient_id, kind, payload)
    values (p_call_id, auth.uid(), p_recipient_id, p_kind, p_payload)
    returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.send_call_signal(uuid, uuid, text, jsonb) from public, anon;
grant execute on function public.send_call_signal(uuid, uuid, text, jsonb) to authenticated;
