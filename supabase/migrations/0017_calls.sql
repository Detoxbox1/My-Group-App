-- B5: private 1:1 voice/video calls with row-protected WebRTC signaling.
create table public.call_sessions (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  caller_id uuid not null references public.profiles(id) on delete cascade,
  callee_id uuid not null references public.profiles(id) on delete cascade,
  mode text not null check (mode in ('voice', 'video')),
  status text not null default 'ringing' check (status in ('ringing', 'accepted', 'declined', 'missed', 'ended', 'failed')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  ended_at timestamptz,
  check (caller_id <> callee_id)
);
create index call_sessions_caller_recent on public.call_sessions(caller_id, created_at desc);
create index call_sessions_callee_recent on public.call_sessions(callee_id, created_at desc);
create index call_sessions_pending_callee on public.call_sessions(callee_id, created_at desc) where status = 'ringing';

alter table public.call_sessions enable row level security;
create policy "call parties read session" on public.call_sessions
  for select to authenticated using (caller_id = auth.uid() or callee_id = auth.uid());
revoke insert, update, delete on public.call_sessions from authenticated, anon;

grant select on public.call_sessions to authenticated;

create table public.call_signals (
  id bigint generated always as identity primary key,
  call_id uuid not null references public.call_sessions(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('offer', 'answer', 'ice')),
  payload jsonb not null,
  created_at timestamptz not null default now()
);
create index call_signals_target_order on public.call_signals(call_id, recipient_id, id);
alter table public.call_signals enable row level security;
create policy "call parties read their signaling" on public.call_signals
  for select to authenticated using (sender_id = auth.uid() or recipient_id = auth.uid());
revoke insert, update, delete on public.call_signals from authenticated, anon;
grant select on public.call_signals to authenticated;

create or replace function public.start_call(p_conversation_id uuid, p_callee_id uuid, p_mode text)
returns public.call_sessions language plpgsql security definer set search_path = public as $$
declare v_call public.call_sessions%rowtype;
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
  if exists (
    select 1 from public.call_sessions s
    where s.status in ('ringing', 'accepted')
      and (s.caller_id in (auth.uid(), p_callee_id) or s.callee_id in (auth.uid(), p_callee_id))
      and s.created_at > now() - interval '2 minutes'
  ) then raise exception 'call_busy'; end if;
  insert into public.call_sessions(conversation_id, caller_id, callee_id, mode)
    values (p_conversation_id, auth.uid(), p_callee_id, p_mode)
    returning * into v_call;
  return v_call;
end $$;

create or replace function public.respond_to_call(p_call_id uuid, p_action text)
returns public.call_sessions language plpgsql security definer set search_path = public as $$
declare v_call public.call_sessions%rowtype; v_next text;
begin
  if p_action not in ('accept', 'decline', 'missed') then raise exception 'bad_call_action'; end if;
  select * into v_call from public.call_sessions where id = p_call_id for update;
  if not found then raise exception 'call_not_found'; end if;
  if v_call.callee_id <> auth.uid() then raise exception 'callee_only'; end if;
  if v_call.status <> 'ringing' then raise exception 'call_already_handled'; end if;
  v_next := case p_action when 'accept' then 'accepted' when 'decline' then 'declined' else 'missed' end;
  update public.call_sessions set status = v_next,
    accepted_at = case when v_next = 'accepted' then now() else accepted_at end,
    ended_at = case when v_next <> 'accepted' then now() else ended_at end
    where id = p_call_id returning * into v_call;
  return v_call;
end $$;

create or replace function public.finish_call(p_call_id uuid, p_failed boolean default false)
returns public.call_sessions language plpgsql security definer set search_path = public as $$
declare v_call public.call_sessions%rowtype;
begin
  select * into v_call from public.call_sessions where id = p_call_id for update;
  if not found then raise exception 'call_not_found'; end if;
  if auth.uid() not in (v_call.caller_id, v_call.callee_id) then raise exception 'call_party_only'; end if;
  if v_call.status in ('ringing', 'accepted') then
    update public.call_sessions set status = case when p_failed then 'failed' else 'ended' end, ended_at = now()
      where id = p_call_id returning * into v_call;
  end if;
  return v_call;
end $$;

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
  if v.status not in ('ringing', 'accepted') then raise exception 'call_not_active'; end if;
  insert into public.call_signals(call_id, sender_id, recipient_id, kind, payload)
    values (p_call_id, auth.uid(), p_recipient_id, p_kind, p_payload)
    returning id into v_id;
  return v_id;
end $$;

create or replace function public.get_call_signals(p_call_id uuid, p_after_id bigint default 0)
returns setof public.call_signals language sql stable security definer set search_path = public as $$
  select s.* from public.call_signals s
  join public.call_sessions c on c.id = s.call_id
  where s.call_id = p_call_id and s.id > p_after_id
    and auth.uid() in (c.caller_id, c.callee_id)
    and s.recipient_id = auth.uid()
  order by s.id;
$$;

revoke execute on function public.start_call(uuid, uuid, text) from public, anon;
revoke execute on function public.respond_to_call(uuid, text) from public, anon;
revoke execute on function public.finish_call(uuid, boolean) from public, anon;
revoke execute on function public.send_call_signal(uuid, uuid, text, jsonb) from public, anon;
revoke execute on function public.get_call_signals(uuid, bigint) from public, anon;
grant execute on function public.start_call(uuid, uuid, text) to authenticated;
grant execute on function public.respond_to_call(uuid, text) to authenticated;
grant execute on function public.finish_call(uuid, boolean) to authenticated;
grant execute on function public.send_call_signal(uuid, uuid, text, jsonb) to authenticated;
grant execute on function public.get_call_signals(uuid, bigint) to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.call_sessions;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.call_signals;
exception when duplicate_object then null; end $$;
