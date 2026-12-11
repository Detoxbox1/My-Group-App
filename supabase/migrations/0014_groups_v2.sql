-- 0014: v1.5 groups — discovery, invite links, join requests, ownership transfer
-- B1 of the approved v1.5 mockups. Verified live with scripts/v15-probe.mjs.

alter table public.conversations add column if not exists category text;

create or replace function public.is_group_admin(conv uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.conversation_participants
    where conversation_id = conv and user_id = auth.uid() and role in ('owner', 'admin')
  );
$$;

create or replace function public.is_group_owner(conv uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.conversation_participants
    where conversation_id = conv and user_id = auth.uid() and role = 'owner'
  );
$$;

-- ============================== invite links (mockup G1) ==============================

create table public.group_invite_links (
  conversation_id uuid primary key references public.conversations(id) on delete cascade,
  code text not null unique,
  anyone_can_join boolean not null default true,
  expires_at timestamptz,
  revoked boolean not null default false,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

alter table public.group_invite_links enable row level security;

create policy "link visible to members" on public.group_invite_links
  for select to authenticated using (public.is_conversation_member(conversation_id));
create policy "admins manage link" on public.group_invite_links
  for insert to authenticated with check (public.is_group_admin(conversation_id));
create policy "admins edit link" on public.group_invite_links
  for update to authenticated
  using (public.is_group_admin(conversation_id)) with check (public.is_group_admin(conversation_id));
create policy "admins delete link" on public.group_invite_links
  for delete to authenticated using (public.is_group_admin(conversation_id));

-- ============================== direct invites (existing table, RLS) ==============================

alter table public.group_invites enable row level security;

create policy "invites visible to parties + members" on public.group_invites
  for select to authenticated using (
    invitee_id = auth.uid() or inviter_id = auth.uid()
    or public.is_conversation_member(conversation_id)
  );
create policy "members send invites" on public.group_invites
  for insert to authenticated with check (
    inviter_id = auth.uid() and invitee_id <> auth.uid()
    and public.is_conversation_member(conversation_id)
  );
create policy "invitee responds" on public.group_invites
  for update to authenticated
  using (invitee_id = auth.uid()) with check (invitee_id = auth.uid());
create policy "inviter or admin cancels" on public.group_invites
  for delete to authenticated using (
    inviter_id = auth.uid() or public.is_group_admin(conversation_id)
  );

-- ============================== join requests (mockup G3) ==============================

create table public.join_requests (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references public.profiles(id)
);

create unique index join_requests_pending_uq
  on public.join_requests (conversation_id, user_id) where status = 'pending';

alter table public.join_requests enable row level security;

create policy "requests visible to party + admins" on public.join_requests
  for select to authenticated using (
    user_id = auth.uid() or public.is_group_admin(conversation_id)
  );
create policy "request as self" on public.join_requests
  for insert to authenticated with check (user_id = auth.uid());
create policy "decide or withdraw" on public.join_requests
  for update to authenticated
  using (user_id = auth.uid() or public.is_group_admin(conversation_id))
  with check (user_id = auth.uid() or public.is_group_admin(conversation_id));

create or replace function public.enforce_request_join_rate()
returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  select count(*) into n from public.join_requests
    where user_id = new.user_id and created_at > now() - interval '1 day';
  if n >= 20 then raise exception 'rate_limited'; end if;
  return new;
end $$;

create trigger join_request_rate before insert on public.join_requests
  for each row execute function public.enforce_request_join_rate();

-- ============================== RPCs ==============================

create or replace function public.create_invite_link(conv uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v_code text;
begin
  if not public.is_group_admin(conv) then raise exception 'admin_only'; end if;
  loop
    v_code := upper(substr(translate(encode(extensions.gen_random_bytes(8), 'base64'), '+/=', 'ABC'), 1, 8));
    exit when not exists (select 1 from public.group_invite_links where code = v_code);
  end loop;
  insert into public.group_invite_links (conversation_id, code, created_by)
    values (conv, v_code, auth.uid())
    on conflict (conversation_id) do update
      set code = excluded.code, revoked = false, expires_at = null, created_by = excluded.created_by;
  return v_code;
end $$;

create or replace function public.set_invite_link_options(
  conv uuid, p_anyone_can_join boolean, p_expires_at timestamptz
) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_group_admin(conv) then raise exception 'admin_only'; end if;
  update public.group_invite_links
    set anyone_can_join = p_anyone_can_join, expires_at = p_expires_at
    where conversation_id = conv;
end $$;

create or replace function public.revoke_invite_links(conv uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_group_admin(conv) then raise exception 'admin_only'; end if;
  update public.group_invite_links set revoked = true where conversation_id = conv;
end $$;

create or replace function public.group_invite_details(p_code text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v record;
begin
  select l.conversation_id, l.anyone_can_join, c.title, c.description, c.avatar_url,
    (select count(*)::int from public.conversation_participants cp where cp.conversation_id = c.id) as member_count
  into v
  from public.group_invite_links l
  join public.conversations c on c.id = l.conversation_id
  where l.code = p_code and not l.revoked
    and (l.expires_at is null or l.expires_at > now());
  if not found then return jsonb_build_object('found', false); end if;
  return jsonb_build_object(
    'found', true,
    'conversation_id', v.conversation_id,
    'title', v.title,
    'description', v.description,
    'avatar_url', v.avatar_url,
    'member_count', v.member_count,
    'anyone_can_join', v.anyone_can_join
  );
end $$;

create or replace function public.join_group_by_invite(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v record;
begin
  select l.conversation_id, l.anyone_can_join into v
  from public.group_invite_links l
  where l.code = p_code and not l.revoked
    and (l.expires_at is null or l.expires_at > now());
  if not found then raise exception 'invite_invalid'; end if;
  if exists (
    select 1 from public.conversation_participants
    where conversation_id = v.conversation_id and user_id = auth.uid()
  ) then
    return jsonb_build_object('status', 'already_member');
  end if;
  if v.anyone_can_join then
    insert into public.conversation_participants (conversation_id, user_id, role)
      values (v.conversation_id, auth.uid(), 'member');
    return jsonb_build_object('status', 'joined');
  end if;
  insert into public.join_requests (conversation_id, user_id)
    values (v.conversation_id, auth.uid())
    on conflict do nothing;
  return jsonb_build_object('status', 'requested');
end $$;

create or replace function public.join_public_group(conv uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_type public.conversation_type; v_privacy text;
begin
  select type, privacy into v_type, v_privacy from public.conversations where id = conv;
  if not found or v_type is distinct from 'group' or v_privacy is distinct from 'public' then
    raise exception 'not_public';
  end if;
  if exists (
    select 1 from public.conversation_participants
    where conversation_id = conv and user_id = auth.uid()
  ) then
    return jsonb_build_object('status', 'already_member');
  end if;
  insert into public.conversation_participants (conversation_id, user_id, role)
    values (conv, auth.uid(), 'member');
  return jsonb_build_object('status', 'joined');
end $$;

create or replace function public.request_join(conv uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_type public.conversation_type;
begin
  select type into v_type from public.conversations where id = conv;
  if not found or v_type is distinct from 'group' then raise exception 'not_a_group'; end if;
  if exists (
    select 1 from public.conversation_participants
    where conversation_id = conv and user_id = auth.uid()
  ) then
    return jsonb_build_object('status', 'already_member');
  end if;
  insert into public.join_requests (conversation_id, user_id)
    values (conv, auth.uid())
    on conflict do nothing;
  return jsonb_build_object('status', 'requested');
end $$;

create or replace function public.decide_join_request(p_request_id uuid, p_approve boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.join_requests%rowtype;
begin
  select * into v from public.join_requests where id = p_request_id;
  if not found then raise exception 'request_not_found'; end if;
  if not public.is_group_admin(v.conversation_id) then raise exception 'admin_only'; end if;
  if v.status is distinct from 'pending' then raise exception 'already_decided'; end if;
  if p_approve then
    update public.join_requests
      set status = 'approved', decided_at = now(), decided_by = auth.uid()
      where id = p_request_id;
    insert into public.conversation_participants (conversation_id, user_id, role)
      values (v.conversation_id, v.user_id, 'member')
      on conflict do nothing;
    return jsonb_build_object('status', 'approved');
  end if;
  update public.join_requests
    set status = 'declined', decided_at = now(), decided_by = auth.uid()
    where id = p_request_id;
  return jsonb_build_object('status', 'declined');
end $$;

create or replace function public.respond_group_invite(p_invite_id uuid, p_accept boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.group_invites%rowtype;
begin
  select * into v from public.group_invites where id = p_invite_id;
  if not found then raise exception 'invite_not_found'; end if;
  if v.invitee_id is distinct from auth.uid() then raise exception 'not_your_invite'; end if;
  if v.status is distinct from 'pending' then raise exception 'already_decided'; end if;
  if p_accept then
    update public.group_invites set status = 'accepted' where id = p_invite_id;
    insert into public.conversation_participants (conversation_id, user_id, role)
      values (v.conversation_id, auth.uid(), 'member')
      on conflict do nothing;
    return jsonb_build_object('status', 'accepted');
  end if;
  update public.group_invites set status = 'declined' where id = p_invite_id;
  return jsonb_build_object('status', 'declined');
end $$;

create or replace function public.discover_groups(
  p_search text default null, p_category text default null, p_limit int default 20
) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
  from (
    select
      c.id, c.title, c.description, c.avatar_url, c.category,
      (select count(*)::int from public.conversation_participants cp where cp.conversation_id = c.id) as member_count,
      (select count(*)::int from public.conversation_participants cp
        where cp.conversation_id = c.id and public.are_friends(auth.uid(), cp.user_id)
      ) as friend_count,
      (select coalesce(jsonb_agg(jsonb_build_object('username', pr.username, 'avatar_url', pr.avatar_url)), '[]'::jsonb)
        from (
          select cp.user_id from public.conversation_participants cp
          where cp.conversation_id = c.id
          order by cp.joined_at limit 3
        ) m join public.profiles pr on pr.id = m.user_id
      ) as sample_members
    from public.conversations c
    where c.type = 'group' and c.privacy = 'public'
      and (p_category is null or c.category = p_category)
      and (p_search is null or c.title ilike '%' || p_search || '%'
           or coalesce(c.description, '') ilike '%' || p_search || '%')
    order by member_count desc
    limit greatest(least(p_limit, 50), 1)
  ) t;
$$;

create or replace function public.transfer_ownership(conv uuid, p_new_owner uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_group_owner(conv) then raise exception 'owner_only'; end if;
  if not exists (
    select 1 from public.conversation_participants
    where conversation_id = conv and user_id = p_new_owner
  ) then
    raise exception 'not_a_member';
  end if;
  update public.conversation_participants
    set role = 'admin' where conversation_id = conv and user_id = auth.uid();
  update public.conversation_participants
    set role = 'owner' where conversation_id = conv and user_id = p_new_owner;
end $$;

revoke execute on function public.is_group_admin(uuid) from public, anon;
grant execute on function public.is_group_admin(uuid) to authenticated;
revoke execute on function public.is_group_owner(uuid) from public, anon;
grant execute on function public.is_group_owner(uuid) to authenticated;
revoke execute on function public.create_invite_link(uuid) from public, anon;
grant execute on function public.create_invite_link(uuid) to authenticated;
revoke execute on function public.set_invite_link_options(uuid, boolean, timestamptz) from public, anon;
grant execute on function public.set_invite_link_options(uuid, boolean, timestamptz) to authenticated;
revoke execute on function public.revoke_invite_links(uuid) from public, anon;
grant execute on function public.revoke_invite_links(uuid) to authenticated;
revoke execute on function public.group_invite_details(text) from public, anon;
grant execute on function public.group_invite_details(text) to authenticated;
revoke execute on function public.join_group_by_invite(text) from public, anon;
grant execute on function public.join_group_by_invite(text) to authenticated;
revoke execute on function public.join_public_group(uuid) from public, anon;
grant execute on function public.join_public_group(uuid) to authenticated;
revoke execute on function public.request_join(uuid) from public, anon;
grant execute on function public.request_join(uuid) to authenticated;
revoke execute on function public.decide_join_request(uuid, boolean) from public, anon;
grant execute on function public.decide_join_request(uuid, boolean) to authenticated;
revoke execute on function public.respond_group_invite(uuid, boolean) from public, anon;
grant execute on function public.respond_group_invite(uuid, boolean) to authenticated;
revoke execute on function public.discover_groups(text, text, int) from public, anon;
grant execute on function public.discover_groups(text, text, int) to authenticated;
revoke execute on function public.transfer_ownership(uuid, uuid) from public, anon;
grant execute on function public.transfer_ownership(uuid, uuid) to authenticated;
