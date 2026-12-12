-- B5: no-answer timeout. Either call party may mark a ringing call missed after 35s.
create or replace function public.expire_call(p_call_id uuid)
returns public.call_sessions language plpgsql security definer set search_path = public as $$
declare v_call public.call_sessions%rowtype;
begin
  select * into v_call from public.call_sessions where id = p_call_id for update;
  if not found then raise exception 'call_not_found'; end if;
  if auth.uid() not in (v_call.caller_id, v_call.callee_id) then raise exception 'call_party_only'; end if;
  if v_call.status = 'ringing' and v_call.created_at < now() - interval '35 seconds' then
    update public.call_sessions set status = 'missed', ended_at = now() where id = p_call_id returning * into v_call;
  end if;
  return v_call;
end $$;
revoke execute on function public.expire_call(uuid) from public, anon;
grant execute on function public.expire_call(uuid) to authenticated;
