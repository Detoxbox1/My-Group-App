-- 0026: close direct-table authorization gaps and keep one-to-one/group media private.
-- Apply after 0025_native_push_tokens.sql.

-- Relationship helpers must not be usable as arbitrary-user graph oracles.
create or replace function public.are_friends(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select auth.uid() is not null and auth.uid() in (a, b) and exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.requester_id = a and f.addressee_id = b) or (f.requester_id = b and f.addressee_id = a))
  );
$$;
revoke execute on function public.are_friends(uuid, uuid) from public, anon;
grant execute on function public.are_friends(uuid, uuid) to authenticated;

create or replace function public.is_blocked_between(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select auth.uid() is not null and auth.uid() in (a, b) and exists (
    select 1 from public.blocked_users x
    where (x.blocker_id = a and x.blocked_id = b) or (x.blocker_id = b and x.blocked_id = a)
  );
$$;
revoke execute on function public.is_blocked_between(uuid, uuid) from public, anon;
grant execute on function public.is_blocked_between(uuid, uuid) to authenticated;

create or replace function public.mutual_friends_count(a uuid, b uuid)
returns integer language sql stable security definer set search_path = public
as $$
  select case when a is distinct from auth.uid() then 0 else (
    select count(distinct case when mine.requester_id = a then mine.addressee_id else mine.requester_id end)::int
    from public.friendships mine
    join public.friendships theirs on theirs.status = 'accepted'
      and (theirs.requester_id = b or theirs.addressee_id = b)
      and (case when theirs.requester_id = b then theirs.addressee_id else theirs.requester_id end)
        = (case when mine.requester_id = a then mine.addressee_id else mine.requester_id end)
    where mine.status = 'accepted' and (mine.requester_id = a or mine.addressee_id = a)
  ) end;
$$;
revoke execute on function public.mutual_friends_count(uuid, uuid) from public, anon;
grant execute on function public.mutual_friends_count(uuid, uuid) to authenticated;

create or replace function public.can_send_friend_request(target uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select case
    when auth.uid() is null or target = auth.uid() then false
    when public.is_blocked_between(auth.uid(), target) then false
    when public.are_friends(auth.uid(), target) then true
    else coalesce((
      select case s.friend_requests_from
        when 'everyone' then true
        when 'friends_of_friends' then exists (
          select 1 from public.friend_ids(auth.uid()) mine
          join public.friendships common on common.status = 'accepted'
            and ((common.requester_id = mine and common.addressee_id = target)
              or (common.requester_id = target and common.addressee_id = mine))
        )
        else false
      end
      from public.user_settings s where s.user_id = target
    ), true)
  end;
$$;
revoke execute on function public.can_send_friend_request(uuid) from public, anon;
grant execute on function public.can_send_friend_request(uuid) to authenticated;

-- ---------- profile privacy and privileged columns ----------
create or replace function public.can_view_profile(target uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select target = auth.uid() or (
    auth.uid() is not null
    and not public.is_blocked_between(auth.uid(), target)
    and exists (
      select 1
      from public.user_settings s
      where s.user_id = target
        and (
          s.profile_visibility = 'everyone'
          or (s.profile_visibility = 'friends' and public.are_friends(auth.uid(), target))
        )
    )
  );
$$;
revoke execute on function public.can_view_profile(uuid) from public, anon;
grant execute on function public.can_view_profile(uuid) to authenticated;

drop policy if exists "profiles_select_unless_blocked" on public.profiles;
create policy "profiles_select_by_visibility" on public.profiles
  for select to authenticated using (public.can_view_profile(id));

-- Do not let public clients enumerate online timestamps or the admin flag.
-- Curated SECURITY DEFINER RPCs continue returning privacy-filtered last_seen_at.
revoke select on table public.profiles from public, anon, authenticated;
grant select (id, username, full_name, bio, avatar_url, cover_url, created_at, updated_at)
  on table public.profiles to authenticated;
revoke update on table public.profiles from public, anon, authenticated;
grant update (username, full_name, bio, avatar_url, cover_url, updated_at)
  on table public.profiles to authenticated;

create or replace function public.touch_presence()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  update public.profiles set last_seen_at = now() where id = auth.uid();
end $$;
revoke execute on function public.touch_presence() from public, anon;
grant execute on function public.touch_presence() to authenticated;

create or replace function public.is_app_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin);
$$;
revoke execute on function public.is_app_admin() from public, anon;
grant execute on function public.is_app_admin() to authenticated;

drop policy if exists "reports_select_own_or_admin" on public.reports;
create policy "reports_select_own_or_admin" on public.reports
  for select to authenticated using (reporter_id = auth.uid() or public.is_app_admin());
drop policy if exists "reports_update_admin" on public.reports;
create policy "reports_update_admin" on public.reports
  for update to authenticated using (public.is_app_admin()) with check (public.is_app_admin());

create or replace function public.friend_count(target uuid)
returns integer language sql stable security definer set search_path = public
as $$
  select case when public.can_view_profile(target) then (
    select count(*)::int from public.friendships f
    where f.status = 'accepted' and (f.requester_id = target or f.addressee_id = target)
  ) else 0 end;
$$;

create or replace function public.list_conversation_members(conv uuid)
returns table (user_id uuid, role public.group_role, full_name text, username text, avatar_url text, last_seen_at timestamptz)
language sql stable security definer set search_path = public
as $$
  select p.id, cp.role, p.full_name, p.username, p.avatar_url,
    case when s.show_last_seen and (s.show_online or p.last_seen_at < now() - interval '5 minutes')
      then p.last_seen_at else null end
  from public.conversation_participants cp
  join public.profiles p on p.id = cp.user_id
  join public.user_settings s on s.user_id = p.id
  where cp.conversation_id = conv and public.is_conversation_member(conv)
  order by cp.joined_at;
$$;
revoke execute on function public.list_conversation_members(uuid) from public, anon;
grant execute on function public.list_conversation_members(uuid) to authenticated;

-- ---------- friendships: requests can only be created pending, accepted by recipient ----------
drop policy if exists "friendships_insert_request" on public.friendships;
create policy "friendships_insert_request" on public.friendships
  for insert to authenticated
  with check (
    requester_id = auth.uid()
    and status = 'pending'
    and public.can_send_friend_request(addressee_id)
  );
revoke execute on function public.can_send_friend_request(uuid) from public, anon;
grant execute on function public.can_send_friend_request(uuid) to authenticated;
drop policy if exists "friendships_update_participants" on public.friendships;
revoke update on table public.friendships from public, anon, authenticated;

create or replace function public.respond_to_friend_request(p_request_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v public.friendships%rowtype;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into v from public.friendships where id = p_request_id for update;
  if not found then raise exception 'request_not_found'; end if;
  if v.addressee_id is distinct from auth.uid() then raise exception 'recipient_only'; end if;
  if v.status <> 'pending' then raise exception 'request_already_decided'; end if;
  if p_accept then
    update public.friendships set status = 'accepted', updated_at = now() where id = p_request_id;
  else
    delete from public.friendships where id = p_request_id;
  end if;
end $$;
revoke execute on function public.respond_to_friend_request(uuid, boolean) from public, anon;
grant execute on function public.respond_to_friend_request(uuid, boolean) to authenticated;

-- Direct-message privacy is enforced by the database, even when a conversation already exists.
create or replace function public.start_private_conversation(other uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare conv uuid; target_messages_from text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if other is null or other = auth.uid() then raise exception 'invalid_recipient'; end if;
  if public.is_blocked_between(auth.uid(), other) then raise exception 'user_blocked'; end if;
  select messages_from into target_messages_from from public.user_settings where user_id = other;
  if not found then raise exception 'profile_not_found'; end if;
  if target_messages_from = 'friends' and not public.are_friends(auth.uid(), other) then
    raise exception 'recipient_accepts_messages_from_friends_only';
  end if;
  select c.id into conv
  from public.conversations c
  join public.conversation_participants p1 on p1.conversation_id = c.id and p1.user_id = auth.uid()
  join public.conversation_participants p2 on p2.conversation_id = c.id and p2.user_id = other
  where c.type = 'private'
  limit 1;
  if conv is null then
    insert into public.conversations (type, created_by) values ('private', auth.uid()) returning id into conv;
    insert into public.conversation_participants (conversation_id, user_id)
      values (conv, auth.uid()), (conv, other);
  end if;
  return conv;
end $$;
revoke execute on function public.start_private_conversation(uuid) from public, anon;
grant execute on function public.start_private_conversation(uuid) to authenticated;

create or replace function public.create_group(p_title text, p_description text default null, p_privacy text default 'private')
returns uuid language plpgsql security definer set search_path = public as $$
declare conv uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_title is null or char_length(trim(p_title)) not between 1 and 80 then raise exception 'bad_title'; end if;
  if p_privacy not in ('private', 'public') then raise exception 'bad_privacy'; end if;
  insert into public.conversations (type, created_by, title, description, privacy)
    values ('group', auth.uid(), trim(p_title), p_description, p_privacy)
    returning id into conv;
  insert into public.conversation_participants (conversation_id, user_id, role)
    values (conv, auth.uid(), 'owner');
  return conv;
end $$;
revoke execute on function public.create_group(text, text, text) from public, anon;
grant execute on function public.create_group(text, text, text) to authenticated;

create or replace function public.mark_conversation_read(conv uuid, msg uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_conversation_member(conv) then raise exception 'not_a_member'; end if;
  if msg is not null and not exists (
    select 1 from public.messages m where m.id = msg and m.conversation_id = conv
  ) then raise exception 'message_not_in_conversation'; end if;
  update public.conversation_participants
    set last_read_message_id = msg
    where conversation_id = conv and user_id = auth.uid();
end $$;
revoke execute on function public.mark_conversation_read(uuid, uuid) from public, anon;
grant execute on function public.mark_conversation_read(uuid, uuid) to authenticated;

create or replace function public.enforce_private_message_privacy()
returns trigger language plpgsql security definer set search_path = public as $$
declare other_user uuid; messages_setting text;
begin
  if exists (select 1 from public.conversations c where c.id = new.conversation_id and c.type = 'private') then
    select cp.user_id into other_user from public.conversation_participants cp
      where cp.conversation_id = new.conversation_id and cp.user_id <> new.sender_id limit 1;
    if other_user is null then raise exception 'private_chat_recipient_missing'; end if;
    if public.is_blocked_between(new.sender_id, other_user) then raise exception 'user_blocked'; end if;
    select s.messages_from into messages_setting from public.user_settings s where s.user_id = other_user;
    if messages_setting = 'friends' and not public.are_friends(new.sender_id, other_user) then
      raise exception 'recipient_accepts_messages_from_friends_only';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists enforce_private_message_privacy on public.messages;
create trigger enforce_private_message_privacy
  before insert on public.messages for each row execute function public.enforce_private_message_privacy();

-- ---------- group membership: no self-join or role/identity tampering through REST ----------
drop policy if exists "participants_manage_by_admins" on public.conversation_participants;
create policy "participants_manage_by_admins" on public.conversation_participants
  for insert to authenticated
  with check (public.is_group_admin(conversation_id) and role = 'member');
drop policy if exists "participants_update_self_or_admin" on public.conversation_participants;
revoke update, delete on table public.conversation_participants from public, anon, authenticated;
drop policy if exists "participants_delete_self_or_admin" on public.conversation_participants;

create or replace function public.guard_conversation_participant_changes()
returns trigger language plpgsql security definer set search_path = public as $$
declare actor_role public.group_role;
begin
  if tg_op = 'INSERT' then
    if new.role = 'owner' then
      if not exists (
        select 1 from public.conversations c where c.id = new.conversation_id
          and c.type = 'group' and c.created_by = auth.uid()
      ) or exists (
        select 1 from public.conversation_participants p where p.conversation_id = new.conversation_id
      ) then raise exception 'owner_role_reserved_for_group_creator'; end if;
    elsif new.role <> 'member' then
      raise exception 'new_members_must_start_as_member';
    end if;
    return new;
  elsif tg_op = 'UPDATE' then
    if new.conversation_id is distinct from old.conversation_id
       or new.user_id is distinct from old.user_id
       or new.joined_at is distinct from old.joined_at then
      raise exception 'membership_identity_immutable';
    end if;
    if new.role is distinct from old.role then
      actor_role := public.p_group_role(old.conversation_id);
      if old.user_id = auth.uid()
         and not (old.role = 'owner' and new.role = 'admin' and exists (
           select 1 from public.conversation_participants other
           where other.conversation_id = old.conversation_id
             and other.user_id <> old.user_id and other.role = 'owner'
         )) then
        raise exception 'cannot_change_own_role';
      end if;
      if actor_role is distinct from 'owner' then raise exception 'owner_only'; end if;
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    if old.user_id <> auth.uid() then
      actor_role := public.p_group_role(old.conversation_id);
      if old.role = 'owner' then raise exception 'cannot_remove_owner'; end if;
      if actor_role is distinct from 'owner' and not (actor_role = 'admin' and old.role = 'member') then
        raise exception 'not_allowed_to_remove_member';
      end if;
    end if;
    return old;
  end if;
  return null;
end $$;
drop trigger if exists guard_conversation_participant_changes on public.conversation_participants;
create trigger guard_conversation_participant_changes
  before insert or update or delete on public.conversation_participants
  for each row execute function public.guard_conversation_participant_changes();

-- Ownership transfer assigns the successor first so the guard never permits a headless group.
create or replace function public.transfer_ownership(conv uuid, p_new_owner uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_group_owner(conv) then raise exception 'owner_only'; end if;
  if p_new_owner = auth.uid() then raise exception 'already_owner'; end if;
  if not exists (
    select 1 from public.conversation_participants
    where conversation_id = conv and user_id = p_new_owner
  ) then raise exception 'not_a_member'; end if;
  update public.conversation_participants set role = 'owner'
    where conversation_id = conv and user_id = p_new_owner;
  update public.conversation_participants set role = 'admin'
    where conversation_id = conv and user_id = auth.uid();
end $$;
revoke execute on function public.transfer_ownership(uuid, uuid) from public, anon;
grant execute on function public.transfer_ownership(uuid, uuid) to authenticated;

-- ---------- conversations/messages: remove broad write paths ----------
drop policy if exists "conversations_update_group_admins" on public.conversations;
drop policy if exists "conversations_insert_self" on public.conversations;
revoke insert, update, delete on table public.conversations from public, anon, authenticated;

create or replace function public.set_group_category(conv uuid, p_category text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_group_admin(conv) then raise exception 'admin_only'; end if;
  update public.conversations
    set category = nullif(left(trim(coalesce(p_category, '')), 80), '')
    where id = conv and type = 'group';
  if not found then raise exception 'not_a_group'; end if;
end $$;
revoke execute on function public.set_group_category(uuid, text) from public, anon;
grant execute on function public.set_group_category(uuid, text) to authenticated;

revoke update on table public.messages from public, anon, authenticated;
grant update (content, edited_at) on table public.messages to authenticated;
drop policy if exists "messages_update_sender_only" on public.messages;
create policy "messages_update_sender_only" on public.messages
  for update to authenticated
  using (sender_id = auth.uid() and public.is_conversation_member(conversation_id) and deleted_at is null)
  with check (sender_id = auth.uid() and public.is_conversation_member(conversation_id) and deleted_at is null);

create or replace function public.guard_message_edits()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.media_url is not null
       and coalesce(auth.role(), '') <> 'service_role'
       and new.media_url !~ ('^' || new.conversation_id::text || '/' || new.sender_id::text || '/[^/]+$') then
      raise exception 'chat_media_must_use_private_bucket';
    end if;
    return new;
  end if;
  if new.id is distinct from old.id
     or new.conversation_id is distinct from old.conversation_id
     or new.sender_id is distinct from old.sender_id
     or new.created_at is distinct from old.created_at
     or new.media_type is distinct from old.media_type
     or new.reply_to_id is distinct from old.reply_to_id
     or (old.deleted_at is not null and new.deleted_at is null) then
    raise exception 'message_identity_or_media_immutable';
  end if;
  if new.media_url is distinct from old.media_url
     and coalesce(auth.role(), '') <> 'service_role'
     and not (old.deleted_at is null and new.deleted_at is not null and new.media_url is null) then
    raise exception 'message_media_reference_immutable';
  end if;
  if new.media_url is not null
     and new.media_url !~ ('^' || new.conversation_id::text || '/' || new.sender_id::text || '/[^/]+$')
     and new.media_url !~ '^https?://[^/]+/storage/v1/object/public/media/' then
    raise exception 'invalid_chat_media_reference';
  end if;
  return new;
end $$;
drop trigger if exists guard_message_edits on public.messages;
create trigger guard_message_edits
  before insert or update on public.messages
  for each row execute function public.guard_message_edits();

create or replace function public.delete_message(msg_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare m_row public.messages%rowtype; my_role public.group_role;
begin
  select * into m_row from public.messages where id = msg_id for update;
  if not found then raise exception 'not_found'; end if;
  if m_row.sender_id <> auth.uid() then
    select p.role into my_role
    from public.conversation_participants p
    join public.conversations c on c.id = p.conversation_id
    where p.conversation_id = m_row.conversation_id
      and p.user_id = auth.uid() and c.type = 'group';
    if my_role is null or my_role not in ('owner', 'admin') then raise exception 'not_allowed'; end if;
  end if;
  update public.messages
    set deleted_at = coalesce(deleted_at, now()), content = 'Message deleted', media_url = null
    where id = msg_id;
end $$;
revoke execute on function public.delete_message(uuid) from public, anon;
grant execute on function public.delete_message(uuid) to authenticated;

create or replace function public.delete_my_account()
returns text[] language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v record; v_media text[];
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select coalesce(array_agg(
    case when m.media_url ~ ('^' || m.conversation_id::text || '/' || m.sender_id::text || '/[^/]+$')
      then 'chat-media:' || m.media_url else m.media_url end
  ), '{}') into v_media
  from public.messages m where m.sender_id = v_uid and m.media_url is not null;

  for v in select conversation_id from public.conversation_participants where user_id = v_uid loop
    perform public.leave_group(v.conversation_id);
  end loop;

  update public.messages
    set content = 'Message deleted', media_url = null, deleted_at = now()
    where sender_id = v_uid and deleted_at is null;
  delete from public.friendships where requester_id = v_uid or addressee_id = v_uid;
  delete from public.blocked_users where blocker_id = v_uid or blocked_id = v_uid;
  delete from public.profiles where id = v_uid;
  delete from auth.users where id = v_uid;
  return v_media;
end;
$$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Group invitees may decide their own invites only through the validated RPC.
drop policy if exists "invites_update_invitee" on public.group_invites;
drop policy if exists "invitee responds" on public.group_invites;
revoke update on table public.group_invites from public, anon, authenticated;

-- ---------- private chat-media bucket ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'chat-media', 'chat-media', false, 52428800,
  array['image/jpeg','image/png','image/webp','audio/webm','audio/mp4','audio/mpeg','audio/ogg','audio/aac','audio/x-m4a']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
create or replace function private.chat_media_is_referenced(object_name text)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.messages m
    where m.media_url = object_name and m.deleted_at is null
  );
$$;
revoke execute on function private.chat_media_is_referenced(text) from public, anon;
grant execute on function private.chat_media_is_referenced(text) to authenticated;

drop policy if exists "chat media member read" on storage.objects;
create policy "chat media member read" on storage.objects
  for select to authenticated using (
    bucket_id = 'chat-media'
    and exists (
      select 1 from public.conversation_participants cp
      where cp.conversation_id::text = (storage.foldername(name))[1]
        and cp.user_id = auth.uid()
    )
    and private.chat_media_is_referenced(name)
  );
drop policy if exists "chat media uploader insert" on storage.objects;
create policy "chat media uploader insert" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'chat-media'
    and (storage.foldername(name))[2] = auth.uid()::text
    and exists (
      select 1 from public.conversation_participants cp
      where cp.conversation_id::text = (storage.foldername(name))[1]
        and cp.user_id = auth.uid()
    )
  );
drop policy if exists "chat media uploader delete" on storage.objects;
create policy "chat media cleanup unreferenced" on storage.objects
  for delete to authenticated using (
    bucket_id = 'chat-media'
    and not private.chat_media_is_referenced(name)
    and (
      (storage.foldername(name))[2] = auth.uid()::text
      or exists (
        select 1 from public.conversation_participants cp
        where cp.conversation_id::text = (storage.foldername(name))[1]
          and cp.user_id = auth.uid() and cp.role in ('owner', 'admin')
      )
    )
  );

-- Prevent new chat uploads from being written to the globally public media bucket.
drop policy if exists "media insert own folder" on storage.objects;
create policy "media insert own folder" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'media'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (storage.foldername(name))[2] <> 'chat'
  );
drop policy if exists "media update own" on storage.objects;
create policy "media update own" on storage.objects
  for update to authenticated using (
    bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text
    and (storage.foldername(name))[2] <> 'chat'
  ) with check (
    bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text
    and (storage.foldername(name))[2] <> 'chat'
  );

drop policy if exists "group media insert admins" on storage.objects;
create policy "group media insert admins" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'media'
    and (storage.foldername(name))[2] in ('avatar', 'cover')
    and exists (
      select 1 from public.conversations c
      where c.id::text = (storage.foldername(name))[1]
        and c.type = 'group' and public.is_group_admin(c.id)
    )
  );
drop policy if exists "group media update admins" on storage.objects;
create policy "group media update admins" on storage.objects
  for update to authenticated using (
    bucket_id = 'media'
    and (storage.foldername(name))[2] in ('avatar', 'cover')
    and exists (
      select 1 from public.conversations c
      where c.id::text = (storage.foldername(name))[1]
        and c.type = 'group' and public.is_group_admin(c.id)
    )
  ) with check (
    bucket_id = 'media'
    and (storage.foldername(name))[2] in ('avatar', 'cover')
    and exists (
      select 1 from public.conversations c
      where c.id::text = (storage.foldername(name))[1]
        and c.type = 'group' and public.is_group_admin(c.id)
    )
  );
drop policy if exists "group media delete admins" on storage.objects;
create policy "group media delete admins" on storage.objects
  for delete to authenticated using (
    bucket_id = 'media'
    and (storage.foldername(name))[2] in ('avatar', 'cover')
    and exists (
      select 1 from public.conversations c
      where c.id::text = (storage.foldername(name))[1]
        and c.type = 'group' and public.is_group_admin(c.id)
    )
  );

-- friend_count privacy: only return a value for a profile visible to this viewer.
revoke execute on function public.friend_count(uuid) from public, anon;
grant execute on function public.friend_count(uuid) to authenticated;
