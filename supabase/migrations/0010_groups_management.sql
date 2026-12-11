-- 0010_groups_management.sql
-- Phase 5: DB-enforced group roles & management, group profile, pins,
-- announcements mode. Same philosophy as 0009: the UI can lie, the DB can't.

alter table public.conversations
  add column if not exists cover_url text,
  add column if not exists pinned_message_id uuid references public.messages (id) on delete set null,
  add column if not exists announcements_only boolean not null default false;

-- Caller's role in a conversation (null if not a participant).
create or replace function public.p_group_role(conv uuid)
returns public.group_role
language sql stable security definer set search_path = public
as $$
  select role from public.conversation_participants
  where conversation_id = conv and user_id = auth.uid();
$$;

-- Owner promotes/demotes (to admin or member only; never self; never the owner).
create or replace function public.set_group_member_role(conv uuid, target uuid, new_role text)
returns void language plpgsql security definer set search_path = public as $$
declare my_role public.group_role;
begin
  select role into my_role from public.conversation_participants
  where conversation_id = conv and user_id = auth.uid();
  if my_role is distinct from 'owner' then raise exception 'owner_only'; end if;
  if target = auth.uid() then raise exception 'cannot_change_own_role'; end if;
  if new_role not in ('admin', 'member') then raise exception 'bad_role'; end if;
  update public.conversation_participants
  set role = new_role::public.group_role
  where conversation_id = conv and user_id = target;
  if not found then raise exception 'not_a_member'; end if;
end $$;

-- Owner removes anyone but the owner; admin removes plain members only.
create or replace function public.remove_group_member(conv uuid, target uuid)
returns void language plpgsql security definer set search_path = public as $$
declare my_role public.group_role; target_role public.group_role;
begin
  select role into my_role from public.conversation_participants
  where conversation_id = conv and user_id = auth.uid();
  if my_role is null then raise exception 'not_a_member'; end if;
  if target = auth.uid() then raise exception 'use_leave_group'; end if;
  select role into target_role from public.conversation_participants
  where conversation_id = conv and user_id = target;
  if target_role is null then raise exception 'not_a_member'; end if;
  if target_role = 'owner' then raise exception 'cannot_remove_owner'; end if;
  if my_role = 'admin' and target_role <> 'member' then raise exception 'admin_removes_members_only'; end if;
  delete from public.conversation_participants
  where conversation_id = conv and user_id = target;
end $$;

-- Any member can leave. An owner who leaves passes ownership to the
-- earliest-joined admin (or member) first — the group never goes headless.
create or replace function public.leave_group(conv uuid)
returns void language plpgsql security definer set search_path = public as $$
declare my_role public.group_role; heir uuid;
begin
  select role into my_role from public.conversation_participants
  where conversation_id = conv and user_id = auth.uid();
  if my_role is null then raise exception 'not_a_member'; end if;
  if my_role = 'owner' then
    select user_id into heir from public.conversation_participants
    where conversation_id = conv and user_id <> auth.uid()
    order by (role = 'admin') desc, joined_at asc nulls first, user_id asc
    limit 1;
    if heir is not null then
      update public.conversation_participants
      set role = 'owner'::public.group_role
      where conversation_id = conv and user_id = heir;
    end if;
  end if;
  delete from public.conversation_participants
  where conversation_id = conv and user_id = auth.uid();
end $$;

-- Owner deletes the whole group (messages and participants included).
create or replace function public.delete_group(conv uuid)
returns void language plpgsql security definer set search_path = public as $$
declare my_role public.group_role;
begin
  select role into my_role from public.conversation_participants
  where conversation_id = conv and user_id = auth.uid();
  if my_role is distinct from 'owner' then raise exception 'owner_only'; end if;
  if not exists (select 1 from public.conversations where id = conv and type = 'group') then
    raise exception 'not_a_group';
  end if;
  delete from public.messages where conversation_id = conv;
  delete from public.conversation_participants where conversation_id = conv;
  delete from public.conversations where id = conv;
end $$;

-- Owner/admin edit the group profile (name, description, avatar, cover,
-- privacy, announcements mode).
create or replace function public.update_group_profile(
  conv uuid,
  p_title text,
  p_description text,
  p_avatar_url text,
  p_cover_url text,
  p_privacy text,
  p_announcements_only boolean
) returns void language plpgsql security definer set search_path = public as $$
declare my_role public.group_role;
begin
  select role into my_role from public.conversation_participants
  where conversation_id = conv and user_id = auth.uid();
  if my_role is null or my_role not in ('owner', 'admin') then raise exception 'admin_only'; end if;
  if not exists (select 1 from public.conversations where id = conv and type = 'group') then
    raise exception 'not_a_group';
  end if;
  if p_title is null or char_length(p_title) not between 1 and 80 then
    raise exception 'bad_title';
  end if;
  if p_privacy not in ('private', 'public') then raise exception 'bad_privacy'; end if;
  update public.conversations
  set title = p_title,
      description = p_description,
      avatar_url = p_avatar_url,
      cover_url = p_cover_url,
      privacy = p_privacy,
      announcements_only = coalesce(p_announcements_only, false)
  where id = conv;
end $$;

-- Owner/admin pin one message per group (msg = null unpins).
create or replace function public.pin_message(conv uuid, msg uuid)
returns void language plpgsql security definer set search_path = public as $$
declare my_role public.group_role;
begin
  select role into my_role from public.conversation_participants
  where conversation_id = conv and user_id = auth.uid();
  if my_role is null or my_role not in ('owner', 'admin') then raise exception 'admin_only'; end if;
  if msg is not null and not exists (
    select 1 from public.messages where id = msg and conversation_id = conv and deleted_at is null
  ) then raise exception 'bad_message'; end if;
  update public.conversations set pinned_message_id = msg where id = conv;
end $$;

-- Soft-delete: always your own message; in groups owner/admin may moderate.
create or replace function public.delete_message(msg_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare m_row public.messages%rowtype; my_role public.group_role;
begin
  select * into m_row from public.messages where id = msg_id;
  if not found then raise exception 'not_found'; end if;
  if m_row.sender_id <> auth.uid() then
    select p.role into my_role
    from public.conversation_participants p
    join public.conversations c on c.id = p.conversation_id
    where p.conversation_id = m_row.conversation_id
      and p.user_id = auth.uid()
      and c.type = 'group';
    if my_role is null or my_role not in ('owner', 'admin') then
      raise exception 'not_allowed';
    end if;
  end if;
  update public.messages set deleted_at = now(), content = null where id = msg_id;
end $$;

-- Announcements mode: only owner/admin may send. (Block enforcement from 0009
-- stays in its own trigger.)
create or replace function public.enforce_group_send_rules()
returns trigger language plpgsql security definer set search_path = public as $$
declare g_row record;
begin
  select c.type, c.announcements_only, p.role
  into g_row
  from public.conversations c
  left join public.conversation_participants p
    on p.conversation_id = c.id and p.user_id = new.sender_id
  where c.id = new.conversation_id;

  if g_row.type = 'group' and g_row.announcements_only
     and coalesce(g_row.role::text, '') not in ('owner', 'admin') then
    raise exception 'announcements_only';
  end if;
  return new;
end $$;

drop trigger if exists enforce_group_send_rules on public.messages;
create trigger enforce_group_send_rules
  before insert on public.messages
  for each row execute function public.enforce_group_send_rules();

-- App roles: RPCs are the only management path the app uses; direct-table
-- policies (0003) remain as a backstop.
revoke all on function public.set_group_member_role(uuid, uuid, text) from public, anon;
revoke all on function public.remove_group_member(uuid, uuid) from public, anon;
revoke all on function public.leave_group(uuid) from public, anon;
revoke all on function public.delete_group(uuid) from public, anon;
revoke all on function public.update_group_profile(uuid, text, text, text, text, text, boolean) from public, anon;
revoke all on function public.pin_message(uuid, uuid) from public, anon;
revoke all on function public.delete_message(uuid) from public, anon;
grant execute on function public.set_group_member_role(uuid, uuid, text) to authenticated;
grant execute on function public.remove_group_member(uuid, uuid) to authenticated;
grant execute on function public.leave_group(uuid) to authenticated;
grant execute on function public.delete_group(uuid) to authenticated;
grant execute on function public.update_group_profile(uuid, text, text, text, text, text, boolean) to authenticated;
grant execute on function public.pin_message(uuid, uuid) to authenticated;
grant execute on function public.delete_message(uuid) to authenticated;
