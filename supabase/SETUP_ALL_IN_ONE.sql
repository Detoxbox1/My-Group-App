-- My Group — complete fresh-project schema (generated from supabase/migrations).
-- For a database that already has migrations, apply only the new migration(s).
-- For a brand-new Supabase project, run this file once in the SQL Editor.
-- Never run this full script against a database that already has these objects.


-- ===== Source: supabase/migrations/0001_core_schema.sql =====
-- My Group — 0001: Core schema (v1)
-- Conventions: uuid PKs, timestamptz, soft delete via deleted_at, enums for roles.
-- Design decision (2026-12-09): UNIFIED chat model — one `conversations` + one `messages` table.

-- ============ ENUMS ============
create type conversation_type as enum ('private', 'group');
create type group_role as enum ('owner', 'admin', 'member');
create type friend_status as enum ('pending', 'accepted');
create type invite_status as enum ('pending', 'accepted', 'declined');
create type report_target as enum ('user', 'message', 'post', 'comment', 'group', 'story');
create type report_status as enum ('pending', 'reviewed', 'resolved', 'dismissed');
create type media_kind as enum ('image', 'video', 'voice', 'file');

-- ============ PROFILES ============
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,24}$'),
  full_name text not null,
  bio text not null default '',
  avatar_url text,
  cover_url text,
  is_admin boolean not null default false,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  profile_visibility text not null default 'friends' check (profile_visibility in ('everyone', 'friends', 'nobody')),
  friend_requests_from text not null default 'everyone' check (friend_requests_from in ('everyone', 'friends_of_friends')),
  messages_from text not null default 'everyone' check (messages_from in ('everyone', 'friends')),
  show_online boolean not null default true,
  show_last_seen boolean not null default true,
  story_privacy text not null default 'friends',
  notify_messages boolean not null default true,
  notify_friends boolean not null default true,
  notify_groups boolean not null default true,
  notify_posts boolean not null default true,
  theme_mode text not null default 'system',
  updated_at timestamptz not null default now()
);

-- ============ SOCIAL GRAPH ============
create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status friend_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);
create index idx_friendships_addressee on public.friendships (addressee_id, status);
create index idx_friendships_requester on public.friendships (requester_id, status);

create table public.blocked_users (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index idx_blocked_blocked on public.blocked_users (blocked_id);

-- ============ CONVERSATIONS (private + group) ============
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  type conversation_type not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  -- group-only fields (null for private)
  title text check (title is null or char_length(title) between 1 and 80),
  description text,
  avatar_url text,
  cover_url text,
  privacy text not null default 'private' check (privacy in ('private', 'public')),
  check (type = 'private' or title is not null)
);
create index idx_conversations_last_msg on public.conversations (last_message_at desc);

create table public.conversation_participants (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role group_role not null default 'member',
  last_read_message_id uuid, -- FK added below (messages table comes later)
  muted boolean not null default false,
  pinned boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index idx_participants_user on public.conversation_participants (user_id);

-- ============ MESSAGES ============
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  content text,
  media_url text,
  media_type media_kind,
  reply_to_id uuid references public.messages (id) on delete set null,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz,
  check (content is not null or media_url is not null)
);
create index idx_messages_conv_created on public.messages (conversation_id, created_at desc);

alter table public.conversation_participants
  add constraint fk_participants_last_read
  foreign key (last_read_message_id) references public.messages (id) on delete set null;

create table public.message_reactions (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  emoji text not null check (char_length(emoji) <= 8),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

create table public.group_invites (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  inviter_id uuid not null references public.profiles (id) on delete cascade,
  invitee_id uuid not null references public.profiles (id) on delete cascade,
  status invite_status not null default 'pending',
  created_at timestamptz not null default now(),
  unique (conversation_id, invitee_id)
);

-- ============ DEVICES / NOTIFICATIONS / REPORTS ============
create table public.devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  expo_push_token text,
  device_name text,
  platform text,
  last_active_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index idx_devices_user on public.devices (user_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  type text not null,
  entity_id uuid,
  body text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index idx_notifications_user on public.notifications (user_id, created_at desc);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  target_type report_target not null,
  target_id uuid not null,
  reason text not null,
  details text,
  status report_status not null default 'pending',
  reviewed_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index idx_reports_status on public.reports (status, created_at desc);

-- ============ UPDATED_AT HELPER ============
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger trg_settings_updated before update on public.user_settings
  for each row execute function public.set_updated_at();
create trigger trg_friendships_updated before update on public.friendships
  for each row execute function public.set_updated_at();

-- ===== Source: supabase/migrations/0002_functions.sql =====
-- My Group — 0002: Functions & triggers
-- Helpers are SECURITY DEFINER so RLS policies can call them without recursion.

-- Auto-create profile + settings when an auth user is created (handles OTP signup).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, username, full_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', 'user_' || substr(replace(new.id::text, '-', ''), 1, 10)),
    coalesce(new.raw_user_meta_data->>'full_name', 'My Group User')
  );
  insert into public.user_settings (user_id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Membership check (no RLS recursion).
create or replace function public.is_conversation_member(conv uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from conversation_participants
    where conversation_id = conv and user_id = auth.uid()
  );
$$;

-- Friendship check (either direction, accepted).
create or replace function public.are_friends(a uuid, b uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from friendships
    where status = 'accepted'
      and ((requester_id = a and addressee_id = b) or (requester_id = b and addressee_id = a))
  );
$$;

-- Block check (either direction).
create or replace function public.is_blocked_between(a uuid, b uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from blocked_users
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;

-- Find-or-create a private conversation (the "New Chat" entry point).
create or replace function public.start_private_conversation(other uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  conv uuid;
begin
  if other = auth.uid() then
    raise exception 'cannot_start_conversation_with_self';
  end if;
  if public.is_blocked_between(auth.uid(), other) then
    raise exception 'user_blocked';
  end if;

  select c.id into conv
  from conversations c
  join conversation_participants p1 on p1.conversation_id = c.id and p1.user_id = auth.uid()
  join conversation_participants p2 on p2.conversation_id = c.id and p2.user_id = other
  where c.type = 'private'
  limit 1;

  if conv is null then
    insert into conversations (type, created_by) values ('private', auth.uid())
      returning id into conv;
    insert into conversation_participants (conversation_id, user_id)
      values (conv, auth.uid()), (conv, other);
  end if;
  return conv;
end;
$$;

-- Create a group; caller becomes owner.
create or replace function public.create_group(p_title text, p_description text default null, p_privacy text default 'private')
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  conv uuid;
begin
  insert into conversations (type, created_by, title, description, privacy)
  values ('group', auth.uid(), p_title, p_description, p_privacy)
    returning id into conv;
  insert into conversation_participants (conversation_id, user_id, role)
    values (conv, auth.uid(), 'owner');
  return conv;
end;
$$;

-- Mark conversation read up to a message.
create or replace function public.mark_conversation_read(conv uuid, msg uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update conversation_participants
  set last_read_message_id = msg
  where conversation_id = conv and user_id = auth.uid();
$$;

-- Keep conversations.last_message_at fresh.
create or replace function public.touch_conversation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update conversations set last_message_at = now() where id = new.conversation_id;
  return new;
end;
$$;

create trigger trg_message_touch
  after insert on public.messages
  for each row execute function public.touch_conversation();

-- ===== Source: supabase/migrations/0003_rls_policies.sql =====
-- My Group — 0003: Row Level Security
-- Priority order from PLAN.md §19: messages → blocks → participants → groups → notifications.
-- Every private table is locked to authenticated users; writes are scoped to owners/members.

alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.friendships enable row level security;
alter table public.blocked_users enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.messages enable row level security;
alter table public.message_reactions enable row level security;
alter table public.group_invites enable row level security;
alter table public.devices enable row level security;
alter table public.notifications enable row level security;
alter table public.reports enable row level security;

-- ============ PROFILES ============
-- Visible to any authenticated user unless blocked either way (search needs this).
create policy "profiles_select_unless_blocked" on public.profiles
  for select to authenticated
  using (not public.is_blocked_between(auth.uid(), id));

create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());
-- insert happens only via handle_new_user trigger (security definer) — no client insert policy.

-- ============ USER SETTINGS ============
create policy "settings_select_own" on public.user_settings
  for select to authenticated using (user_id = auth.uid());
create policy "settings_update_own" on public.user_settings
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ============ FRIENDSHIPS ============
create policy "friendships_select_participants" on public.friendships
  for select to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());

create policy "friendships_insert_request" on public.friendships
  for insert to authenticated
  with check (
    requester_id = auth.uid()
    and not public.is_blocked_between(auth.uid(), addressee_id)
  );

create policy "friendships_update_participants" on public.friendships
  for update to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid())
  with check (requester_id = auth.uid() or addressee_id = auth.uid());

create policy "friendships_delete_participants" on public.friendships
  for delete to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());

-- ============ BLOCKS ============
create policy "blocks_select_own" on public.blocked_users
  for select to authenticated using (blocker_id = auth.uid());
create policy "blocks_insert_own" on public.blocked_users
  for insert to authenticated
  with check (blocker_id = auth.uid() and blocked_id <> auth.uid());
create policy "blocks_delete_own" on public.blocked_users
  for delete to authenticated using (blocker_id = auth.uid());

-- ============ CONVERSATIONS ============
create policy "conversations_select_members" on public.conversations
  for select to authenticated using (public.is_conversation_member(id));
-- inserts go through security-definer RPCs (start_private_conversation / create_group)

create policy "conversations_update_group_admins" on public.conversations
  for update to authenticated
  using (
    type = 'group'
    and exists (
      select 1 from conversation_participants p
      where p.conversation_id = id and p.user_id = auth.uid()
        and p.role in ('owner', 'admin')
    )
  );

-- ============ PARTICIPANTS ============
create policy "participants_select_members" on public.conversation_participants
  for select to authenticated using (public.is_conversation_member(conversation_id));

-- Owner/admin manages group membership.
create policy "participants_manage_by_admins" on public.conversation_participants
  for insert to authenticated
  with check (
    exists (
      select 1 from conversation_participants me
      where me.conversation_id = conversation_participants.conversation_id
        and me.user_id = auth.uid() and me.role in ('owner', 'admin')
    )
  );

create policy "participants_update_self_or_admin" on public.conversation_participants
  for update to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from conversation_participants me
      where me.conversation_id = conversation_participants.conversation_id
        and me.user_id = auth.uid() and me.role in ('owner', 'admin')
    )
  );

create policy "participants_delete_self_or_admin" on public.conversation_participants
  for delete to authenticated
  using (
    user_id = auth.uid() -- leave group
    or exists (
      select 1 from conversation_participants me
      where me.conversation_id = conversation_participants.conversation_id
        and me.user_id = auth.uid() and me.role in ('owner', 'admin')
    )
  );

-- ============ MESSAGES ============
create policy "messages_select_members" on public.messages
  for select to authenticated
  using (public.is_conversation_member(conversation_id));

create policy "messages_insert_members" on public.messages
  for insert to authenticated
  with check (
    sender_id = auth.uid()
    and public.is_conversation_member(conversation_id)
    and deleted_at is null
  );

create policy "messages_update_sender_only" on public.messages
  for update to authenticated
  using (sender_id = auth.uid())
  with check (sender_id = auth.uid());

-- ============ REACTIONS ============
create policy "reactions_select_members" on public.message_reactions
  for select to authenticated
  using (
    exists (
      select 1 from messages m
      where m.id = message_id and public.is_conversation_member(m.conversation_id)
    )
  );

create policy "reactions_insert_own" on public.message_reactions
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from messages m
      where m.id = message_id and public.is_conversation_member(m.conversation_id)
    )
  );

create policy "reactions_delete_own" on public.message_reactions
  for delete to authenticated using (user_id = auth.uid());

-- ============ GROUP INVITES ============
create policy "invites_select_involved" on public.group_invites
  for select to authenticated
  using (
    inviter_id = auth.uid() or invitee_id = auth.uid()
    or public.is_conversation_member(conversation_id)
  );

create policy "invites_insert_members" on public.group_invites
  for insert to authenticated
  with check (
    inviter_id = auth.uid() and public.is_conversation_member(conversation_id)
  );

create policy "invites_update_invitee" on public.group_invites
  for update to authenticated
  using (invitee_id = auth.uid()) with check (invitee_id = auth.uid());

-- ============ DEVICES ============
create policy "devices_select_own" on public.devices
  for select to authenticated using (user_id = auth.uid());
create policy "devices_insert_own" on public.devices
  for insert to authenticated with check (user_id = auth.uid());
create policy "devices_update_own" on public.devices
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "devices_delete_own" on public.devices
  for delete to authenticated using (user_id = auth.uid());

-- ============ NOTIFICATIONS ============
create policy "notifications_select_own" on public.notifications
  for select to authenticated using (user_id = auth.uid());
create policy "notifications_update_own" on public.notifications
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
-- inserts via triggers/functions (security definer) — no client insert policy.

-- ============ REPORTS ============
create policy "reports_insert_own" on public.reports
  for insert to authenticated
  with check (reporter_id = auth.uid());

create policy "reports_select_own_or_admin" on public.reports
  for select to authenticated
  using (
    reporter_id = auth.uid()
    or exists (select 1 from profiles p where p.id = auth.uid() and p.is_admin)
  );

create policy "reports_update_admin" on public.reports
  for update to authenticated
  using (exists (select 1 from profiles p where p.id = auth.uid() and p.is_admin));

-- ===== Source: supabase/migrations/0004_storage_media.sql =====
-- ============================================================
-- 0004 — Storage: user media (avatars & covers)
-- Path convention: {user_id}/{kind}/{timestamp}.jpg
--   e.g. 2c058017-…/avatar/1702110000000.jpg
-- Read: public (avatars are public by design).
-- Write: only inside the caller's own folder (RLS on storage.objects).
-- Client re-encodes images before upload (EXIF/location stripped).
-- ============================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "media public read" on storage.objects;
create policy "media public read" on storage.objects
  for select using (bucket_id = 'media');

drop policy if exists "media insert own folder" on storage.objects;
create policy "media insert own folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "media update own" on storage.objects;
create policy "media update own" on storage.objects
  for update to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "media delete own" on storage.objects;
create policy "media delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);

-- ============================================================
-- Public friend counter (profile screens show "N Friends")
-- SECURITY DEFINER so users can see each other's counts without
-- being able to read the underlying friendship rows.
-- ============================================================
create or replace function public.friend_count(target uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::int
  from public.friendships
  where status = 'accepted'
    and (requester_id = target or addressee_id = target);
$$;

revoke execute on function public.friend_count(uuid) from public;
grant execute on function public.friend_count(uuid) to authenticated;

-- ===== Source: supabase/migrations/0005_friends_discovery.sql =====
-- ============================================================
-- 0005 — Friends & discovery: pg_trgm search, profile cards,
--        mutual friends, privacy-wired request rules.
-- Privacy model (from user_settings):
--   profile_visibility: everyone | friends | nobody
--   friend_requests_from: everyone | friends_of_friends
-- ============================================================

create extension if not exists pg_trgm;

create index if not exists idx_profiles_username_trgm
  on public.profiles using gin (username gin_trgm_ops);
create index if not exists idx_profiles_fullname_trgm
  on public.profiles using gin (full_name gin_trgm_ops);

-- Internal helper: ids of a user's accepted friends (NOT exposed to clients).
create or replace function public.friend_ids(u uuid)
returns setof uuid
language sql stable security definer set search_path = public
as $$
  select case when requester_id = u then addressee_id else requester_id end
  from public.friendships
  where status = 'accepted' and (requester_id = u or addressee_id = u);
$$;
revoke execute on function public.friend_ids(uuid) from public, anon, authenticated;

-- Can the current user send a friend request to `target`?
create or replace function public.can_send_friend_request(target uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select case
    when target = auth.uid() then false
    when public.is_blocked_between(auth.uid(), target) then false
    when public.are_friends(auth.uid(), target) then true
    else coalesce((
      select case s.friend_requests_from
        when 'everyone' then true
        when 'friends_of_friends' then exists (
          select 1 from public.friend_ids(auth.uid()) f where public.are_friends(f, target)
        )
        else false
      end
      from public.user_settings s where s.user_id = target
    ), true)
  end;
$$;

-- Friend request insert policy now respects the target's privacy settings.
drop policy if exists "friendships_insert_request" on public.friendships;
create policy "friendships_insert_request" on public.friendships
  for insert to authenticated
  with check (
    requester_id = auth.uid()
    and status = 'pending'
    and public.can_send_friend_request(addressee_id)
  );

-- Search people by username/name (trigram), respecting visibility + blocks.
create or replace function public.search_users(q text, max_results integer default 20)
returns table (id uuid, username text, full_name text, avatar_url text, last_seen_at timestamptz)
language sql stable security definer set search_path = public
as $$
  select p.id, p.username, p.full_name, p.avatar_url,
         case when s.show_last_seen then p.last_seen_at else null end as last_seen_at
  from public.profiles p
  join public.user_settings s on s.user_id = p.id
  where p.id <> auth.uid()
    and not public.is_blocked_between(auth.uid(), p.id)
    and (p.username ilike '%' || q || '%' or p.full_name ilike '%' || q || '%')
    and (
      s.profile_visibility = 'everyone'
      or (s.profile_visibility = 'friends' and public.are_friends(auth.uid(), p.id))
    )
  order by similarity(p.username, q) desc, p.full_name
  limit least(greatest(max_results, 1), 50);
$$;

-- One profile card (for the user page), respecting visibility + blocks.
create or replace function public.get_profile_card(target uuid)
returns table (id uuid, username text, full_name text, bio text, avatar_url text, cover_url text, last_seen_at timestamptz, created_at timestamptz)
language sql stable security definer set search_path = public
as $$
  select p.id, p.username, p.full_name, p.bio, p.avatar_url, p.cover_url,
         case when s.show_last_seen then p.last_seen_at else null end as last_seen_at,
         p.created_at
  from public.profiles p
  join public.user_settings s on s.user_id = p.id
  where p.id = target
    and not public.is_blocked_between(auth.uid(), target)
    and (
      s.profile_visibility = 'everyone'
      or (s.profile_visibility = 'friends' and public.are_friends(auth.uid(), target))
      or target = auth.uid()
    );
$$;

-- My accepted friends as cards.
create or replace function public.my_friend_cards()
returns table (id uuid, username text, full_name text, avatar_url text, last_seen_at timestamptz)
language sql stable security definer set search_path = public
as $$
  select p.id, p.username, p.full_name, p.avatar_url,
         case when s.show_last_seen then p.last_seen_at else null end as last_seen_at
  from public.friendships f
  join public.profiles p
    on p.id = case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end
  join public.user_settings s on s.user_id = p.id
  where f.status = 'accepted'
    and (f.requester_id = auth.uid() or f.addressee_id = auth.uid())
    and not public.is_blocked_between(auth.uid(), p.id)
  order by p.full_name;
$$;

-- Mutual friends count between me and another user.
create or replace function public.mutual_friends_count(a uuid, b uuid)
returns integer
language sql stable security definer set search_path = public
as $$
  select count(distinct f)::int
  from public.friend_ids(a) f
  where public.are_friends(f, b);
$$;

-- Reports: users can file reports about others (admin reviews later).
drop policy if exists "reports_insert_own" on public.reports;
create policy "reports_insert_own" on public.reports
  for insert to authenticated
  with check (reporter_id = auth.uid());

drop policy if exists "reports_select_own" on public.reports;
create policy "reports_select_own" on public.reports
  for select to authenticated
  using (reporter_id = auth.uid());

-- Pending friend requests (incoming + outgoing) with profile cards.
-- Bypasses profile_visibility: contact implies visibility.
create or replace function public.pending_request_cards()
returns table (id uuid, direction text, username text, full_name text, avatar_url text)
language sql stable security definer set search_path = public
as $$
  select f.id,
         case when f.requester_id = auth.uid() then 'outgoing' else 'incoming' end as direction,
         p.username, p.full_name, p.avatar_url
  from public.friendships f
  join public.profiles p
    on p.id = case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end
  where f.status = 'pending'
    and (f.requester_id = auth.uid() or f.addressee_id = auth.uid())
  order by f.created_at desc;
$$;

-- My blocked list with profile cards (for the Blocked tab).
create or replace function public.blocked_cards()
returns table (id uuid, username text, full_name text, avatar_url text)
language sql stable security definer set search_path = public
as $$
  select p.id, p.username, p.full_name, p.avatar_url
  from public.blocked_users b
  join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = auth.uid()
  order by b.created_at desc;
$$;

-- ===== Source: supabase/migrations/0006_chat_core.sql =====
-- ============================================================
-- 0006 — Chat core: realtime publication + conversation feeds
-- ============================================================

-- Enable Supabase Realtime for the chat tables (idempotent).
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
  ) then
    execute 'alter publication supabase_realtime add table public.messages';
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'conversations'
  ) then
    execute 'alter publication supabase_realtime add table public.conversations';
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'conversation_participants'
  ) then
    execute 'alter publication supabase_realtime add table public.conversation_participants';
  end if;
end $$;

-- ============================================================
-- My conversation list: other side's card, last message, unread
-- count, pin/mute state. SECURITY DEFINER (cross-profile reads).
-- ============================================================
create or replace function public.my_conversations()
returns table (
  conversation_id uuid,
  type conversation_type,
  title text,
  avatar_url text,
  other_id uuid,
  other_username text,
  other_full_name text,
  other_avatar text,
  other_last_seen timestamptz,
  last_message text,
  last_message_at timestamptz,
  last_sender_id uuid,
  unread int,
  pinned boolean,
  muted boolean
)
language sql stable security definer set search_path = public
as $$
  select
    c.id, c.type, c.title, c.avatar_url,
    p2.id, p2.username, p2.full_name, p2.avatar_url,
    case when s.show_last_seen then p2.last_seen_at else null end,
    lm.content, c.last_message_at, lm.sender_id,
    (
      select count(*)::int from public.messages m
      where m.conversation_id = c.id
        and m.deleted_at is null
        and m.sender_id <> auth.uid()
        and (cp.last_read_message_id is null or m.created_at > lr.created_at)
    ) as unread,
    cp.pinned, cp.muted
  from public.conversation_participants cp
  join public.conversations c on c.id = cp.conversation_id
  left join public.conversation_participants cp2
    on cp2.conversation_id = c.id and cp2.user_id <> auth.uid() and c.type = 'private'
  left join public.profiles p2 on p2.id = cp2.user_id
  left join public.user_settings s on s.user_id = p2.id
  left join lateral (
    select m.content, m.sender_id from public.messages m
    where m.conversation_id = c.id and m.deleted_at is null
    order by m.created_at desc limit 1
  ) lm on true
  left join public.messages lr on lr.id = cp.last_read_message_id
  where cp.user_id = auth.uid()
  order by cp.pinned desc, c.last_message_at desc;
$$;

revoke execute on function public.my_conversations() from public, anon;
grant execute on function public.my_conversations() to authenticated;

-- ============================================================
-- Message feed for one conversation (member-only), with sender
-- cards, reply previews, and the other side's read watermark.
-- ============================================================
create or replace function public.message_feed(conv uuid, before timestamptz default null, lim int default 50)
returns table (
  id uuid,
  sender_id uuid,
  sender_name text,
  sender_avatar text,
  content text,
  media_url text,
  media_type media_kind,
  reply_to_id uuid,
  reply_preview text,
  created_at timestamptz,
  edited_at timestamptz,
  deleted_at timestamptz,
  other_read_at timestamptz
)
language sql stable security definer set search_path = public
as $$
  select
    m.id, m.sender_id, p.full_name, p.avatar_url,
    m.content, m.media_url, m.media_type, m.reply_to_id,
    (select rp.content from public.messages rp where rp.id = m.reply_to_id),
    m.created_at, m.edited_at, m.deleted_at,
    (
      select lr.created_at
      from public.conversation_participants o
      join public.messages lr on lr.id = o.last_read_message_id
      where o.conversation_id = conv and o.user_id <> auth.uid()
      limit 1
    )
  from public.messages m
  join public.profiles p on p.id = m.sender_id
  where m.conversation_id = conv
    and public.is_conversation_member(conv)
    and (before is null or m.created_at < before)
  order by m.created_at desc
  limit least(lim, 100);
$$;

revoke execute on function public.message_feed(uuid, timestamptz, int) from public, anon;
grant execute on function public.message_feed(uuid, timestamptz, int) to authenticated;

-- ============================================================
-- Pin / mute a conversation (own participant row only).
-- ============================================================
create or replace function public.set_conversation_flags(conv uuid, p_pinned boolean default null, p_muted boolean default null)
returns void
language sql security definer set search_path = public
as $$
  update public.conversation_participants
  set pinned = coalesce(p_pinned, pinned),
      muted = coalesce(p_muted, muted)
  where conversation_id = conv and user_id = auth.uid();
$$;

revoke execute on function public.set_conversation_flags(uuid, boolean, boolean) from public, anon;
grant execute on function public.set_conversation_flags(uuid, boolean, boolean) to authenticated;

-- ===== Source: supabase/migrations/0007_chat_media.sql =====
-- ============================================================
-- 0007 — Chat media: photo + voice uploads
-- - media bucket accepts audio now (photos already allowed)
-- - client re-encodes photos before upload (EXIF/GPS stripped)
-- - chat list previews show "Photo / Voice message" for media rows
-- ============================================================

update storage.buckets
set allowed_mime_types = array[
  'image/jpeg','image/png','image/webp',
  'audio/webm','audio/mp4','audio/mpeg','audio/ogg','audio/aac','audio/x-m4a'
]
where id = 'media';

-- Media-aware last-message preview (same signature; replace body)
create or replace function public.my_conversations()
returns table (
  conversation_id uuid,
  type conversation_type,
  title text,
  avatar_url text,
  other_id uuid,
  other_username text,
  other_full_name text,
  other_avatar text,
  other_last_seen timestamptz,
  last_message text,
  last_message_at timestamptz,
  last_sender_id uuid,
  unread int,
  pinned boolean,
  muted boolean
)
language sql stable security definer set search_path = public
as $$
  select
    c.id, c.type, c.title, c.avatar_url,
    p2.id, p2.username, p2.full_name, p2.avatar_url,
    case when s.show_last_seen then p2.last_seen_at else null end,
    lm.preview, c.last_message_at, lm.sender_id,
    (
      select count(*)::int from public.messages m
      where m.conversation_id = c.id
        and m.deleted_at is null
        and m.sender_id <> auth.uid()
        and (cp.last_read_message_id is null or m.created_at > lr.created_at)
    ) as unread,
    cp.pinned, cp.muted
  from public.conversation_participants cp
  join public.conversations c on c.id = cp.conversation_id
  left join public.conversation_participants cp2
    on cp2.conversation_id = c.id and cp2.user_id <> auth.uid() and c.type = 'private'
  left join public.profiles p2 on p2.id = cp2.user_id
  left join public.user_settings s on s.user_id = p2.id
  left join lateral (
    select
      case
        when m.content is not null then m.content
        when m.media_type = 'image' then '📷 Photo'
        when m.media_type = 'voice' then '🎤 Voice message'
        else '📎 Media'
      end as preview,
      m.sender_id
    from public.messages m
    where m.conversation_id = c.id and m.deleted_at is null
    order by m.created_at desc limit 1
  ) lm on true
  left join public.messages lr on lr.id = cp.last_read_message_id
  where cp.user_id = auth.uid()
  order by cp.pinned desc, c.last_message_at desc;
$$;

revoke execute on function public.my_conversations() from public, anon;
grant execute on function public.my_conversations() to authenticated;

-- ===== Source: supabase/migrations/0008_message_feed_reactions.sql =====
-- ============================================================
-- 0008 — message_feed: emoji reactions + media-aware reply previews
-- Return type changes, so DROP + CREATE (create-or-replace can't
-- alter RETURNS TABLE columns).
-- ============================================================

drop function if exists public.message_feed(uuid, timestamptz, int);

create function public.message_feed(conv uuid, before timestamptz default null, lim int default 50)
returns table (
  id uuid,
  sender_id uuid,
  sender_name text,
  sender_avatar text,
  content text,
  media_url text,
  media_type media_kind,
  reply_to_id uuid,
  reply_preview text,
  created_at timestamptz,
  edited_at timestamptz,
  deleted_at timestamptz,
  other_read_at timestamptz,
  reactions jsonb
)
language sql stable security definer set search_path = public
as $$
  select
    m.id, m.sender_id, p.full_name, p.avatar_url,
    m.content, m.media_url, m.media_type, m.reply_to_id,
    (
      select case
        when rp.deleted_at is not null then 'Message deleted'
        when rp.content is not null then rp.content
        when rp.media_type = 'image' then 'Photo 📷'
        when rp.media_type = 'voice' then 'Voice message 🎤'
        else 'Media'
      end
      from public.messages rp where rp.id = m.reply_to_id
    ),
    m.created_at, m.edited_at, m.deleted_at,
    (
      select lr.created_at
      from public.conversation_participants o
      join public.messages lr on lr.id = o.last_read_message_id
      where o.conversation_id = conv and o.user_id <> auth.uid()
      limit 1
    ),
    coalesce(
      (select jsonb_agg(jsonb_build_object('emoji', r.emoji, 'user_id', r.user_id))
       from public.message_reactions r where r.message_id = m.id),
      '[]'::jsonb
    )
  from public.messages m
  join public.profiles p on p.id = m.sender_id
  where m.conversation_id = conv
    and public.is_conversation_member(conv)
    and (before is null or m.created_at < before)
  order by m.created_at desc
  limit least(lim, 100);
$$;

revoke execute on function public.message_feed(uuid, timestamptz, int) from public, anon;
grant execute on function public.message_feed(uuid, timestamptz, int) to authenticated;

-- ===== Source: supabase/migrations/0009_block_enforcement.sql =====
-- ============================================================
-- 0009 — Block enforcement
-- 1) No messages can be sent between blocked pairs (private chats,
--    either direction) — enforced at the DB, not just the UI.
-- 2) Conversations with a blocked person disappear from my list.
-- ============================================================

create or replace function public.enforce_block_on_message()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if exists (
    select 1
    from public.conversation_participants cp
    join public.conversations c on c.id = cp.conversation_id
    where cp.conversation_id = new.conversation_id
      and cp.user_id <> new.sender_id
      and c.type = 'private'
      and public.is_blocked_between(new.sender_id, cp.user_id)
  ) then
    raise exception 'user_blocked';
  end if;
  return new;
end $$;

drop trigger if exists trg_messages_block on public.messages;
create trigger trg_messages_block
  before insert on public.messages
  for each row execute function public.enforce_block_on_message();

-- Hide conversations involving a blocked pair (private only)
create or replace function public.my_conversations()
returns table (
  conversation_id uuid,
  type conversation_type,
  title text,
  avatar_url text,
  other_id uuid,
  other_username text,
  other_full_name text,
  other_avatar text,
  other_last_seen timestamptz,
  last_message text,
  last_message_at timestamptz,
  last_sender_id uuid,
  unread int,
  pinned boolean,
  muted boolean
)
language sql stable security definer set search_path = public
as $$
  select
    c.id, c.type, c.title, c.avatar_url,
    p2.id, p2.username, p2.full_name, p2.avatar_url,
    case when s.show_last_seen then p2.last_seen_at else null end,
    lm.preview, c.last_message_at, lm.sender_id,
    (
      select count(*)::int from public.messages m
      where m.conversation_id = c.id
        and m.deleted_at is null
        and m.sender_id <> auth.uid()
        and (cp.last_read_message_id is null or m.created_at > lr.created_at)
    ) as unread,
    cp.pinned, cp.muted
  from public.conversation_participants cp
  join public.conversations c on c.id = cp.conversation_id
  left join public.conversation_participants cp2
    on cp2.conversation_id = c.id and cp2.user_id <> auth.uid() and c.type = 'private'
  left join public.profiles p2 on p2.id = cp2.user_id
  left join public.user_settings s on s.user_id = p2.id
  left join lateral (
    select
      case
        when m.content is not null then m.content
        when m.media_type = 'image' then '📷 Photo'
        when m.media_type = 'voice' then '🎤 Voice message'
        else '📎 Media'
      end as preview,
      m.sender_id
    from public.messages m
    where m.conversation_id = c.id and m.deleted_at is null
    order by m.created_at desc limit 1
  ) lm on true
  left join public.messages lr on lr.id = cp.last_read_message_id
  where cp.user_id = auth.uid()
    and (cp2.user_id is null or not public.is_blocked_between(auth.uid(), cp2.user_id))
  order by cp.pinned desc, c.last_message_at desc;
$$;

revoke execute on function public.my_conversations() from public, anon;
grant execute on function public.my_conversations() to authenticated;

-- ===== Source: supabase/migrations/0010_groups_management.sql =====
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

-- ===== Source: supabase/migrations/0011_hardening.sql =====
-- 0011_hardening.sql
-- Track A (release hardening): DB-enforced rate limits + block enforcement
-- on friend requests (defense-in-depth; app already hides blocked users).

-- 30 messages per minute per sender.
create or replace function public.enforce_message_rate()
returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  select count(*) into n from public.messages
  where sender_id = new.sender_id and created_at > now() - interval '60 seconds';
  if n >= 30 then raise exception 'rate_limited'; end if;
  return new;
end $$;

drop trigger if exists enforce_message_rate on public.messages;
create trigger enforce_message_rate
  before insert on public.messages
  for each row execute function public.enforce_message_rate();

-- 20 friend requests per day per requester.
create or replace function public.enforce_request_rate()
returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  select count(*) into n from public.friendships
  where requester_id = new.requester_id and created_at > now() - interval '24 hours';
  if n >= 20 then raise exception 'rate_limited'; end if;
  return new;
end $$;

drop trigger if exists enforce_request_rate on public.friendships;
create trigger enforce_request_rate
  before insert on public.friendships
  for each row execute function public.enforce_request_rate();

-- No friend requests across a block, in either direction.
create or replace function public.enforce_block_on_friend_request()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (
    select 1 from public.blocked_users b
    where (b.blocker_id = new.requester_id and b.blocked_id = new.addressee_id)
       or (b.blocker_id = new.addressee_id and b.blocked_id = new.requester_id)
  ) then
    raise exception 'user_blocked';
  end if;
  return new;
end $$;

drop trigger if exists enforce_block_on_friend_request on public.friendships;
create trigger enforce_block_on_friend_request
  before insert on public.friendships
  for each row execute function public.enforce_block_on_friend_request();

-- ===== Source: supabase/migrations/0012_account_deletion.sql =====
-- 0012: Account deletion (Play "Delete account" requirement)
--
-- delete_my_account(): self-service full account wipe, SECURITY DEFINER:
--   * owner-handover / leave every group
--   * returns the user's chat-media storage paths so the app can purge them
--     via the Storage API (SQL deletion from storage.objects is blocked)
--   * tombstones messages that survive in friends' conversations
--   * deletes friendships, blocks, profile (cascades settings)
--   * deletes the auth user (cascades identities + sessions)
-- The app deletes chat-media files via the Storage API before/after calling.
-- Verified live end-to-end with a throwaway account.

create or replace function public.delete_my_account()
returns text[] language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v record;
  v_media text[];
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  -- collect media paths for the app to purge via the Storage API
  select coalesce(array_agg(media_url), '{}') into v_media
    from public.messages where sender_id = v_uid and media_url is not null;

  -- leave every conversation (handles owner handover + deletes empty groups)
  for v in select conversation_id from public.conversation_participants where user_id = v_uid loop
    perform public.leave_group(v.conversation_id);
  end loop;

  -- tombstone messages that survive in friends' conversations
  update public.messages
    set content = null, media_url = null, deleted_at = now()
    where sender_id = v_uid and deleted_at is null;

  delete from public.friendships
    where requester_id = v_uid or addressee_id = v_uid;
  delete from public.blocked_users
    where blocker_id = v_uid or blocked_id = v_uid;
  delete from public.profiles where id = v_uid;   -- cascades settings

  delete from auth.users where id = v_uid;        -- cascades identities

  return v_media;
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ===== Source: supabase/migrations/0013_social_graph.sql =====
-- 0013: v1.5 social graph — follows, posts, likes, comments, polls, stories
-- B1 of the approved v1.5 mockups. Verified live with scripts/v15-probe.mjs.
-- Order matters: tables → helper functions → trigger functions → policies → triggers.

-- ============================== tables ==============================

create table public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  followed_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followed_id),
  check (follower_id <> followed_id)
);

create table public.polls (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles(id) on delete cascade,
  question text not null check (length(question) between 1 and 300),
  options text[] not null check (array_length(options, 1) between 2 and 4),
  multiple boolean not null default false,
  ends_at timestamptz not null,
  created_at timestamptz not null default now()
);

alter table public.messages
  add column if not exists poll_id uuid references public.polls(id) on delete set null;

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text,
  media_url text,
  media_type text check (media_type in ('image')),
  poll_id uuid references public.polls(id) on delete cascade,
  audience text not null default 'friends' check (audience in ('friends', 'followers')),
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  check (length(content) <= 4000),
  check (content is not null or media_url is not null or poll_id is not null)
);

create index posts_author_created_idx on public.posts (author_id, created_at desc);
create index posts_created_idx on public.posts (created_at desc);

create table public.post_likes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (length(content) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index post_comments_post_idx on public.post_comments (post_id, created_at);

create table public.poll_votes (
  poll_id uuid not null references public.polls(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  option_index smallint not null check (option_index between 0 and 7),
  created_at timestamptz not null default now(),
  primary key (poll_id, user_id, option_index)
);

create table public.stories (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text check (length(content) <= 500),
  media_url text,
  voice_url text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  check (content is not null or media_url is not null or voice_url is not null)
);

create index stories_author_idx on public.stories (author_id, created_at desc);

create table public.story_views (
  story_id uuid not null references public.stories(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (story_id, viewer_id)
);

-- ============================== helper functions ==============================
-- volatile JWT reader for policy checks — never cached across pooled requests
create or replace function public.jwt_uid()
returns uuid language sql volatile set search_path = public as $$
  select nullif(current_setting('request.jwt.claims', true)::jsonb->>'sub', '')::uuid
$$;


create or replace function public.is_following(other uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.follows
    where follower_id = auth.uid() and followed_id = other
  );
$$;

create or replace function public.post_visible(p_author uuid, p_audience text)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when p_author = auth.uid() then true
    when is_blocked_between(auth.uid(), p_author) then false
    when p_audience = 'friends' then are_friends(auth.uid(), p_author)
    when p_audience = 'followers'
      then are_friends(auth.uid(), p_author) or is_following(p_author)
    else false
  end;
$$;

create or replace function public.story_visible(p_author uuid, p_expires_at timestamptz)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when p_author = auth.uid() then true
    when p_expires_at <= now() then false
    when is_blocked_between(auth.uid(), p_author) then false
    else coalesce((
      select case s.story_privacy
        when 'everyone' then true
        when 'followers' then are_friends(auth.uid(), p_author) or is_following(p_author)
        else are_friends(auth.uid(), p_author)
      end
      from public.user_settings s where s.user_id = p_author
    ), are_friends(auth.uid(), p_author))
  end;
$$;

create or replace function public.poll_visible(p uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.polls pl
    where pl.id = p and (
      pl.creator_id = auth.uid()
      or exists (
        select 1 from public.posts po
        where po.poll_id = pl.id and public.post_visible(po.author_id, po.audience)
      )
      or exists (
        select 1 from public.messages m
        where m.poll_id = pl.id and public.is_conversation_member(m.conversation_id)
      )
    )
  );
$$;

-- ============================== trigger functions ==============================

create or replace function public.enforce_follow_rules()
returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if is_blocked_between(new.follower_id, new.followed_id) then
    raise exception 'user_blocked';
  end if;
  select count(*) into n from public.follows
    where follower_id = new.follower_id and created_at > now() - interval '1 day';
  if n >= 50 then raise exception 'rate_limited'; end if;
  return new;
end $$;

create or replace function public.auto_follow_friends()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'accepted' and (tg_op = 'INSERT' or old.status is distinct from 'accepted') then
    insert into public.follows (follower_id, followed_id)
      values (new.requester_id, new.addressee_id) on conflict do nothing;
    insert into public.follows (follower_id, followed_id)
      values (new.addressee_id, new.requester_id) on conflict do nothing;
  end if;
  return new;
end $$;

create or replace function public.post_delete_cleanup()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.poll_id is not null then
    delete from public.polls where id = old.poll_id;
  end if;
  return old;
end $$;

create or replace function public.enforce_post_rate()
returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  select count(*) into n from public.posts
    where author_id = new.author_id and created_at > now() - interval '1 day';
  if n >= 20 then raise exception 'rate_limited'; end if;
  return new;
end $$;

create or replace function public.enforce_comment_rate()
returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  select count(*) into n from public.post_comments
    where author_id = new.author_id and created_at > now() - interval '1 day';
  if n >= 60 then raise exception 'rate_limited'; end if;
  return new;
end $$;

create or replace function public.enforce_vote_rules()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_poll public.polls%rowtype;
begin
  select * into v_poll from public.polls where id = new.poll_id;
  if not found then raise exception 'poll_not_found'; end if;
  if v_poll.ends_at <= now() then raise exception 'poll_closed'; end if;
  if new.option_index >= array_length(v_poll.options, 1) then raise exception 'bad_option'; end if;
  if not public.poll_visible(new.poll_id) then raise exception 'poll_not_visible'; end if;
  if not v_poll.multiple then
    delete from public.poll_votes
      where poll_id = new.poll_id and user_id = new.user_id;
  end if;
  return new;
end $$;

create or replace function public.enforce_story_rate()
returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  select count(*) into n from public.stories
    where author_id = new.author_id and created_at > now() - interval '1 day';
  if n >= 20 then raise exception 'rate_limited'; end if;
  return new;
end $$;

-- ============================== policies ==============================

alter table public.follows enable row level security;
create policy "follows visible" on public.follows
  for select to authenticated using (true);
create policy "follow own" on public.follows
  for insert to authenticated
  with check (follower_id = public.jwt_uid() and not is_blocked_between(follower_id, followed_id));
create policy "unfollow own" on public.follows
  for delete to authenticated using (follower_id = auth.uid());

alter table public.polls enable row level security;
create policy "polls visible with content" on public.polls
  for select to authenticated using (public.poll_visible(id));
create policy "create own poll" on public.polls
  for insert to authenticated with check (creator_id = auth.uid());
create policy "edit own poll" on public.polls
  for update to authenticated using (creator_id = public.jwt_uid()) with check (creator_id = public.jwt_uid());
create policy "delete own poll" on public.polls
  for delete to authenticated using (creator_id = auth.uid());

alter table public.posts enable row level security;
create policy "posts visible" on public.posts
  for select to authenticated using (public.post_visible(author_id, audience));
create policy "create own post" on public.posts
  for insert to authenticated with check (author_id = auth.uid());
create policy "edit own post" on public.posts
  for update to authenticated using (author_id = public.jwt_uid()) with check (author_id = public.jwt_uid());
create policy "delete own post" on public.posts
  for delete to authenticated using (author_id = auth.uid());

alter table public.post_likes enable row level security;
create policy "likes visible" on public.post_likes
  for select to authenticated using (true);
create policy "like as self" on public.post_likes
  for insert to authenticated with check (
    user_id = public.jwt_uid() and exists (
      select 1 from public.posts p
      where p.id = post_id and public.post_visible(p.author_id, p.audience)
    )
  );
create policy "unlike own" on public.post_likes
  for delete to authenticated using (user_id = auth.uid());

alter table public.post_comments enable row level security;
create policy "comments visible" on public.post_comments
  for select to authenticated using (exists (
    select 1 from public.posts p
    where p.id = post_id and public.post_visible(p.author_id, p.audience)
  ));
create policy "comment as self" on public.post_comments
  for insert to authenticated with check (
    author_id = public.jwt_uid() and exists (
      select 1 from public.posts p
      where p.id = post_id and public.post_visible(p.author_id, p.audience)
    )
  );
create policy "delete own or on own post" on public.post_comments
  for delete to authenticated using (
    author_id = auth.uid() or exists (
      select 1 from public.posts p where p.id = post_id and p.author_id = auth.uid()
    )
  );

alter table public.poll_votes enable row level security;
create policy "votes visible" on public.poll_votes
  for select to authenticated using (public.poll_visible(poll_id));
create policy "vote as self" on public.poll_votes
  for insert to authenticated with check (user_id = auth.uid());
create policy "unvote own" on public.poll_votes
  for delete to authenticated using (user_id = public.jwt_uid());

alter table public.stories enable row level security;
create policy "stories visible" on public.stories
  for select to authenticated using (public.story_visible(author_id, expires_at));
create policy "create own story" on public.stories
  for insert to authenticated with check (author_id = auth.uid());
create policy "delete own story" on public.stories
  for delete to authenticated using (author_id = public.jwt_uid());

alter table public.story_views enable row level security;
create policy "view own marks + own story counts" on public.story_views
  for select to authenticated using (
    viewer_id = auth.uid() or exists (
      select 1 from public.stories s where s.id = story_id and s.author_id = auth.uid()
    )
  );
create policy "mark story viewed" on public.story_views
  for insert to authenticated with check (viewer_id = auth.uid());

-- ============================== triggers ==============================

create trigger follow_rules before insert on public.follows
  for each row execute function public.enforce_follow_rules();
create trigger friendship_auto_follow after insert or update of status on public.friendships
  for each row execute function public.auto_follow_friends();
create trigger post_cleanup after delete on public.posts
  for each row execute function public.post_delete_cleanup();
create trigger post_rate before insert on public.posts
  for each row execute function public.enforce_post_rate();
create trigger comment_rate before insert on public.post_comments
  for each row execute function public.enforce_comment_rate();
create trigger vote_rules before insert on public.poll_votes
  for each row execute function public.enforce_vote_rules();
create trigger story_rate before insert on public.stories
  for each row execute function public.enforce_story_rate();

-- ============================== feed / story RPCs ==============================

create or replace function public.get_feed(p_limit int default 20, p_offset int default 0)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
  from (
    select
      p.id, p.content, p.media_url, p.media_type, p.audience,
      p.author_id, p.created_at, p.edited_at,
      pr.username, pr.full_name, pr.avatar_url,
      (select count(*)::int from public.post_likes l where l.post_id = p.id) as like_count,
      (select count(*)::int from public.post_comments c where c.post_id = p.id) as comment_count,
      exists (select 1 from public.post_likes l where l.post_id = p.id and l.user_id = auth.uid()) as liked_by_me,
      case when p.poll_id is null then null else (
        select jsonb_build_object(
          'id', pl.id,
          'question', pl.question,
          'options', to_jsonb(pl.options),
          'multiple', pl.multiple,
          'ends_at', pl.ends_at,
          'open', pl.ends_at > now(),
          'vote_counts', coalesce((
            select jsonb_agg(jsonb_build_object('option_index', x.option_index, 'count', x.c) order by x.option_index)
            from (
              select v.option_index, count(*)::int c
              from public.poll_votes v where v.poll_id = pl.id
              group by v.option_index
            ) x
          ), '[]'::jsonb),
          'my_votes', coalesce((
            select jsonb_agg(v.option_index order by v.option_index)
            from public.poll_votes v where v.poll_id = pl.id and v.user_id = auth.uid()
          ), '[]'::jsonb)
        )
        from public.polls pl where pl.id = p.poll_id
      ) end as poll
    from public.posts p
    join public.profiles pr on pr.id = p.author_id
    where public.post_visible(p.author_id, p.audience)
    order by p.created_at desc
    limit greatest(least(p_limit, 50), 1) offset greatest(p_offset, 0)
  ) t;
$$;

create or replace function public.get_stories()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(t) order by t.is_self desc, t.created_at desc), '[]'::jsonb)
  from (
    select
      s.id, s.author_id, s.content, s.media_url, s.voice_url,
      s.created_at, s.expires_at,
      pr.username, pr.full_name, pr.avatar_url,
      (s.author_id = auth.uid()) as is_self,
      case when s.author_id = auth.uid()
        then (select count(*)::int from public.story_views v where v.story_id = s.id)
        else null
      end as view_count
    from public.stories s
    join public.profiles pr on pr.id = s.author_id
    where public.story_visible(s.author_id, s.expires_at)
      and s.expires_at > now()
    order by s.created_at desc
    limit 100
  ) t;
$$;

revoke execute on function public.get_feed(int, int) from public, anon;
grant execute on function public.get_feed(int, int) to authenticated;
revoke execute on function public.get_stories() from public, anon;
grant execute on function public.get_stories() to authenticated;
revoke execute on function public.is_following(uuid) from public, anon;
grant execute on function public.is_following(uuid) to authenticated;

-- backfill: friendships accepted before this migration get mutual follows too
insert into public.follows (follower_id, followed_id)
  select requester_id, addressee_id from public.friendships where status = 'accepted'
  on conflict do nothing;
insert into public.follows (follower_id, followed_id)
  select addressee_id, requester_id from public.friendships where status = 'accepted'
  on conflict do nothing;

-- ======================= policy hotfixes for v1 tables =======================
-- poll_votes: own votes always visible (also required for PostgREST
-- INSERT .. RETURNING, which re-checks rows against SELECT policies)
drop policy if exists "votes visible" on public.poll_votes;
drop policy if exists "view votes on visible polls" on public.poll_votes;
create policy "view votes on visible polls" on public.poll_votes
  for select to authenticated
  using (
    user_id = public.jwt_uid()
    or exists (
      select 1 from public.polls p
      where p.id = poll_id and public.poll_visible(p.id)
    )
  );

-- conversations: creator can always see own rows (same RETURNING requirement)
drop policy if exists "conversations_select_members" on public.conversations;
create policy "conversations_select_members" on public.conversations
  for select to authenticated
  using (public.is_conversation_member(id) or created_by = public.jwt_uid());

-- conversations: allow self-created rows (default deny previously required the
-- create_group RPC for every insert; direct inserts are safe with this check)
create policy "conversations_insert_self" on public.conversations
  for insert to authenticated with check (created_by = public.jwt_uid());

-- conversation_participants: users can add THEMSELVES (join flows), admins add others.
-- The Phase-2 policy allowed admins only, which blocked self-joins via REST.
drop policy if exists "participants_manage_by_admins" on public.conversation_participants;
create policy "participants_manage_by_admins" on public.conversation_participants
  for insert to authenticated
  with check (user_id = public.jwt_uid() or public.is_group_admin(conversation_id));

-- own membership rows must be visible to their owner (RETURNING requirement)
drop policy if exists "participants_select_members" on public.conversation_participants;
create policy "participants_select_members" on public.conversation_participants
  for select to authenticated
  using (user_id = public.jwt_uid() or public.is_conversation_member(conversation_id));

-- ===== Source: supabase/migrations/0014_groups_v2.sql =====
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

-- ===== Source: supabase/migrations/0015_group_invite_inbox.sql =====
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

-- ===== Source: supabase/migrations/0016_public_group_preview.sql =====
-- B4 F2: complete public group preview without exposing chat message contents.
alter table public.conversations add column if not exists rules text;

create or replace function public.update_group_rules(conv uuid, p_rules text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_group_admin(conv) then raise exception 'admin_only'; end if;
  update public.conversations
    set rules = nullif(left(trim(coalesce(p_rules, '')), 1200), '')
    where id = conv and type = 'group';
end $$;

revoke execute on function public.update_group_rules(uuid, text) from public, anon;
grant execute on function public.update_group_rules(uuid, text) to authenticated;

-- Keep discovery public and privacy-limited: only expose public-group metadata,
-- friend faces for the signed-in viewer, and an activity timestamp (never message text).
create or replace function public.discover_groups(
  p_search text default null, p_category text default null, p_limit int default 20
) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
  from (
    select
      c.id, c.title, c.description, c.avatar_url, c.cover_url, c.rules, c.category,
      (select count(*)::int from public.conversation_participants cp where cp.conversation_id = c.id) as member_count,
      (select count(*)::int from public.conversation_participants cp
        where cp.conversation_id = c.id and public.are_friends(auth.uid(), cp.user_id)
      ) as friend_count,
      (select coalesce(jsonb_agg(jsonb_build_object(
          'full_name', fm.full_name, 'username', fm.username, 'avatar_url', fm.avatar_url
        )), '[]'::jsonb)
        from (
          select pr.full_name, pr.username, pr.avatar_url
          from public.conversation_participants cp
          join public.profiles pr on pr.id = cp.user_id
          where cp.conversation_id = c.id and public.are_friends(auth.uid(), cp.user_id)
          order by cp.joined_at
          limit 3
        ) fm
      ) as friend_members,
      (select max(m.created_at) from public.messages m where m.conversation_id = c.id) as last_activity_at
    from public.conversations c
    where c.type = 'group' and c.privacy = 'public'
      and (p_category is null or c.category = p_category)
      and (p_search is null or c.title ilike '%' || p_search || '%'
           or coalesce(c.description, '') ilike '%' || p_search || '%')
    order by member_count desc
    limit greatest(least(p_limit, 50), 1)
  ) t;
$$;

revoke execute on function public.discover_groups(text, text, int) from public, anon;
grant execute on function public.discover_groups(text, text, int) to authenticated;

-- ===== Source: supabase/migrations/0017_calls.sql =====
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

-- ===== Source: supabase/migrations/0018_call_missed_timeout.sql =====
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

-- ===== Source: supabase/migrations/0019_late_call_signal_noop.sql =====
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

-- ===== Source: supabase/migrations/0020_call_rate_limit.sql =====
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

-- ===== Source: supabase/migrations/0021_purge_call_signals.sql =====
-- B5 privacy: signaling SDP and ICE candidates are ephemeral; retain call history only.
create or replace function public.purge_terminal_call_signals()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('declined', 'missed', 'ended', 'failed')
     and old.status in ('ringing', 'accepted') then
    delete from public.call_signals where call_id = new.id;
  end if;
  return new;
end $$;

create trigger purge_call_signals_after_terminal
  after update of status on public.call_sessions
  for each row execute function public.purge_terminal_call_signals();

-- ===== Source: supabase/migrations/0022_video_media.sql =====
-- 0022: MP4/MOV uploads for Story and feed-post media.
-- Keep the current Free-plan ceiling: 50 MiB per media object.

update public.posts set media_type = 'image' where media_url is not null and media_type is null;
alter table public.posts drop constraint if exists posts_media_type_check;
alter table public.posts add constraint posts_media_type_check
  check (media_type is null or media_type in ('image', 'video'));
alter table public.posts drop constraint if exists posts_media_type_matches_url_check;
alter table public.posts add constraint posts_media_type_matches_url_check
  check ((media_url is null and media_type is null) or (media_url is not null and media_type is not null));

alter table public.stories add column if not exists media_type text;
update public.stories set media_type = 'image' where media_url is not null and media_type is null;
alter table public.stories drop constraint if exists stories_media_type_check;
alter table public.stories add constraint stories_media_type_check
  check (media_type is null or media_type in ('image', 'video'));
alter table public.stories drop constraint if exists stories_media_type_matches_url_check;
alter table public.stories add constraint stories_media_type_matches_url_check
  check ((media_url is null and media_type is null) or (media_url is not null and media_type is not null));

create or replace function public.get_stories()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(t) order by t.is_self desc, t.created_at desc), '[]'::jsonb)
  from (
    select
      s.id, s.author_id, s.content, s.media_url, s.media_type, s.voice_url,
      s.created_at, s.expires_at,
      pr.username, pr.full_name, pr.avatar_url,
      (s.author_id = auth.uid()) as is_self,
      case when s.author_id = auth.uid()
        then (select count(*)::int from public.story_views v where v.story_id = s.id)
        else null
      end as view_count
    from public.stories s
    join public.profiles pr on pr.id = s.author_id
    where public.story_visible(s.author_id, s.expires_at)
      and s.expires_at > now()
    order by s.created_at desc
    limit 100
  ) t;
$$;
revoke execute on function public.get_stories() from public, anon;
grant execute on function public.get_stories() to authenticated;

-- The existing media bucket is public by design for posts/stories. Extend only
-- its allowed content types and the per-object cap; keep all existing types.
update storage.buckets
set file_size_limit = 52428800,
    allowed_mime_types = array[
      'image/jpeg', 'image/png', 'image/webp',
      'audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/aac', 'audio/x-m4a',
      'video/mp4', 'video/quicktime'
    ]
where id = 'media';

-- ===== Source: supabase/migrations/0023_settings_presence.sql =====
-- 0023: make the existing online-visibility setting effective.
-- Show last-seen only when allowed; when online visibility is off, suppress
-- recent timestamps that the client would otherwise render as a green dot.

create or replace function public.search_users(q text, max_results integer default 20)
returns table (id uuid, username text, full_name text, avatar_url text, last_seen_at timestamptz)
language sql stable security definer set search_path = public
as $$
  select p.id, p.username, p.full_name, p.avatar_url,
         case when s.show_last_seen
                   and (s.show_online or p.last_seen_at < now() - interval '5 minutes')
              then p.last_seen_at else null end as last_seen_at
  from public.profiles p
  join public.user_settings s on s.user_id = p.id
  where p.id <> auth.uid()
    and not public.is_blocked_between(auth.uid(), p.id)
    and (p.username ilike '%' || q || '%' or p.full_name ilike '%' || q || '%')
    and (
      s.profile_visibility = 'everyone'
      or (s.profile_visibility = 'friends' and public.are_friends(auth.uid(), p.id))
    )
  order by similarity(p.username, q) desc, p.full_name
  limit least(greatest(max_results, 1), 50);
$$;
revoke execute on function public.search_users(text, integer) from public, anon;
grant execute on function public.search_users(text, integer) to authenticated;

create or replace function public.get_profile_card(target uuid)
returns table (id uuid, username text, full_name text, bio text, avatar_url text, cover_url text, last_seen_at timestamptz, created_at timestamptz)
language sql stable security definer set search_path = public
as $$
  select p.id, p.username, p.full_name, p.bio, p.avatar_url, p.cover_url,
         case when s.show_last_seen
                   and (s.show_online or p.last_seen_at < now() - interval '5 minutes')
              then p.last_seen_at else null end as last_seen_at,
         p.created_at
  from public.profiles p
  join public.user_settings s on s.user_id = p.id
  where p.id = target
    and not public.is_blocked_between(auth.uid(), target)
    and (
      s.profile_visibility = 'everyone'
      or (s.profile_visibility = 'friends' and public.are_friends(auth.uid(), target))
      or target = auth.uid()
    );
$$;
revoke execute on function public.get_profile_card(uuid) from public, anon;
grant execute on function public.get_profile_card(uuid) to authenticated;

create or replace function public.my_friend_cards()
returns table (id uuid, username text, full_name text, avatar_url text, last_seen_at timestamptz)
language sql stable security definer set search_path = public
as $$
  select p.id, p.username, p.full_name, p.avatar_url,
         case when s.show_last_seen
                   and (s.show_online or p.last_seen_at < now() - interval '5 minutes')
              then p.last_seen_at else null end as last_seen_at
  from public.friendships f
  join public.profiles p
    on p.id = case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end
  join public.user_settings s on s.user_id = p.id
  where f.status = 'accepted'
    and (f.requester_id = auth.uid() or f.addressee_id = auth.uid())
    and not public.is_blocked_between(auth.uid(), p.id)
  order by p.full_name;
$$;
revoke execute on function public.my_friend_cards() from public, anon;
grant execute on function public.my_friend_cards() to authenticated;

create or replace function public.my_conversations()
returns table (
  conversation_id uuid,
  type conversation_type,
  title text,
  avatar_url text,
  other_id uuid,
  other_username text,
  other_full_name text,
  other_avatar text,
  other_last_seen timestamptz,
  last_message text,
  last_message_at timestamptz,
  last_sender_id uuid,
  unread int,
  pinned boolean,
  muted boolean
)
language sql stable security definer set search_path = public
as $$
  select
    c.id, c.type, c.title, c.avatar_url,
    p2.id, p2.username, p2.full_name, p2.avatar_url,
    case when s.show_last_seen
              and (s.show_online or p2.last_seen_at < now() - interval '5 minutes')
         then p2.last_seen_at else null end,
    lm.preview, c.last_message_at, lm.sender_id,
    (
      select count(*)::int from public.messages m
      where m.conversation_id = c.id
        and m.deleted_at is null
        and m.sender_id <> auth.uid()
        and (cp.last_read_message_id is null or m.created_at > lr.created_at)
    ) as unread,
    cp.pinned, cp.muted
  from public.conversation_participants cp
  join public.conversations c on c.id = cp.conversation_id
  left join public.conversation_participants cp2
    on cp2.conversation_id = c.id and cp2.user_id <> auth.uid() and c.type = 'private'
  left join public.profiles p2 on p2.id = cp2.user_id
  left join public.user_settings s on s.user_id = p2.id
  left join lateral (
    select
      case
        when m.content is not null then m.content
        when m.media_type = 'image' then '📷 Photo'
        when m.media_type = 'voice' then '🎤 Voice message'
        when m.media_type = 'video' then '🎞 Video'
        else '📎 Media'
      end as preview,
      m.sender_id
    from public.messages m
    where m.conversation_id = c.id and m.deleted_at is null
    order by m.created_at desc limit 1
  ) lm on true
  left join public.messages lr on lr.id = cp.last_read_message_id
  where cp.user_id = auth.uid()
    and (cp2.user_id is null or not public.is_blocked_between(auth.uid(), cp2.user_id))
  order by cp.pinned desc, c.last_message_at desc;
$$;
revoke execute on function public.my_conversations() from public, anon;
grant execute on function public.my_conversations() to authenticated;

-- ===== Source: supabase/migrations/0024_notifications_and_push.sql =====
-- 0024: durable in-app notifications plus database-triggered Expo push dispatch.
create extension if not exists pg_net with schema extensions;
create unique index if not exists devices_expo_push_token_uq
  on public.devices (expo_push_token) where expo_push_token is not null;

-- Notifications are private to their recipient. Users may read, mark read, or delete their own rows.
drop policy if exists "notifications_delete_own" on public.notifications;
create policy "notifications_delete_own" on public.notifications
  for delete to authenticated using (user_id = auth.uid());

-- Realtime powers unread badges and live list updates.
do $$
begin
  if exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) is false then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

create or replace function public.create_user_notification(
  p_user_id uuid,
  p_actor_id uuid,
  p_type text,
  p_entity_id uuid,
  p_body text,
  p_category text
)
returns void
language plpgsql security definer set search_path = public
as $$
declare enabled boolean;
begin
  if p_user_id is null or p_actor_id is null or p_user_id = p_actor_id then return; end if;
  select case p_category
    when 'friends' then notify_friends
    when 'posts' then notify_posts
    when 'messages' then notify_messages
    when 'groups' then notify_groups
    else false
  end into enabled
  from public.user_settings where user_id = p_user_id;
  if coalesce(enabled, false) is not true then return; end if;

  insert into public.notifications (user_id, actor_id, type, entity_id, body)
  values (p_user_id, p_actor_id, p_type, p_entity_id, left(p_body, 240));
end;
$$;
revoke all on function public.create_user_notification(uuid, uuid, text, uuid, text, text) from public, anon, authenticated;

create or replace function public.notify_friendship_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'pending' then
    perform public.create_user_notification(new.addressee_id, new.requester_id, 'friend_request', new.id, 'Sent you a friend request', 'friends');
  end if;
  return new;
end $$;
drop trigger if exists trg_notify_friendship_insert on public.friendships;
create trigger trg_notify_friendship_insert after insert on public.friendships
  for each row execute function public.notify_friendship_insert();

create or replace function public.notify_friendship_accept()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'pending' and new.status = 'accepted' then
    perform public.create_user_notification(new.requester_id, new.addressee_id, 'friend_accept', new.id, 'Accepted your friend request', 'friends');
  end if;
  return new;
end $$;
drop trigger if exists trg_notify_friendship_accept on public.friendships;
create trigger trg_notify_friendship_accept after update of status on public.friendships
  for each row execute function public.notify_friendship_accept();

create or replace function public.notify_new_follow()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.create_user_notification(new.followed_id, new.follower_id, 'follow', new.follower_id, 'Started following you', 'friends');
  return new;
end $$;
drop trigger if exists trg_notify_new_follow on public.follows;
create trigger trg_notify_new_follow after insert on public.follows
  for each row execute function public.notify_new_follow();

create or replace function public.notify_post_like()
returns trigger language plpgsql security definer set search_path = public as $$
declare owner_id uuid;
begin
  select author_id into owner_id from public.posts where id = new.post_id;
  perform public.create_user_notification(owner_id, new.user_id, 'post_like', new.post_id, 'Liked your post', 'posts');
  return new;
end $$;
drop trigger if exists trg_notify_post_like on public.post_likes;
create trigger trg_notify_post_like after insert on public.post_likes
  for each row execute function public.notify_post_like();

create or replace function public.notify_post_comment()
returns trigger language plpgsql security definer set search_path = public as $$
declare owner_id uuid;
begin
  select author_id into owner_id from public.posts where id = new.post_id;
  perform public.create_user_notification(owner_id, new.author_id, 'post_comment', new.post_id, 'Commented on your post', 'posts');
  return new;
end $$;
drop trigger if exists trg_notify_post_comment on public.post_comments;
create trigger trg_notify_post_comment after insert on public.post_comments
  for each row execute function public.notify_post_comment();

create or replace function public.notify_poll_vote()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  owner_id uuid;
  post_id uuid;
begin
  select creator_id into owner_id from public.polls where id = new.poll_id;
  select id into post_id from public.posts where poll_id = new.poll_id order by created_at desc limit 1;
  perform public.create_user_notification(owner_id, new.user_id, 'poll_vote', coalesce(post_id, new.poll_id), 'Voted in your poll', 'posts');
  return new;
end $$;
drop trigger if exists trg_notify_poll_vote on public.poll_votes;
create trigger trg_notify_poll_vote after insert on public.poll_votes
  for each row execute function public.notify_poll_vote();

create or replace function public.notify_message_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  convo public.conversations%rowtype;
  recipient uuid;
  notification_type text;
  notification_category text;
  safe_body text;
begin
  select * into convo from public.conversations where id = new.conversation_id;
  if not found then return new; end if;
  if convo.type = 'group' then
    notification_type := 'group_message';
    notification_category := 'groups';
    safe_body := 'New message in ' || coalesce(convo.title, 'your group');
  else
    notification_type := 'message';
    notification_category := 'messages';
    safe_body := 'Sent you a message';
  end if;

  for recipient in
    select cp.user_id
    from public.conversation_participants cp
    where cp.conversation_id = new.conversation_id
      and cp.user_id <> new.sender_id
      and not cp.muted
  loop
    perform public.create_user_notification(recipient, new.sender_id, notification_type, new.conversation_id, safe_body, notification_category);
  end loop;
  return new;
end $$;
drop trigger if exists trg_notify_message_insert on public.messages;
create trigger trg_notify_message_insert after insert on public.messages
  for each row when (new.deleted_at is null) execute function public.notify_message_insert();

create or replace function public.notify_group_invite()
returns trigger language plpgsql security definer set search_path = public as $$
declare group_name text;
begin
  select title into group_name from public.conversations where id = new.conversation_id;
  perform public.create_user_notification(new.invitee_id, new.inviter_id, 'group_invite', new.conversation_id, 'Invited you to ' || coalesce(group_name, 'a group'), 'groups');
  return new;
end $$;
drop trigger if exists trg_notify_group_invite on public.group_invites;
create trigger trg_notify_group_invite after insert on public.group_invites
  for each row when (new.status = 'pending') execute function public.notify_group_invite();

create or replace function public.notify_join_request()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  group_name text;
  admin_id uuid;
begin
  select title into group_name from public.conversations where id = new.conversation_id;
  for admin_id in
    select cp.user_id from public.conversation_participants cp
    where cp.conversation_id = new.conversation_id and cp.role in ('owner', 'admin') and cp.user_id <> new.user_id
  loop
    perform public.create_user_notification(admin_id, new.user_id, 'join_request', new.conversation_id, 'Requested to join ' || coalesce(group_name, 'your group'), 'groups');
  end loop;
  return new;
end $$;
drop trigger if exists trg_notify_join_request on public.join_requests;
create trigger trg_notify_join_request after insert on public.join_requests
  for each row execute function public.notify_join_request();

-- Push dispatch is asynchronous and uses a Vault-stored shared secret. The secret is provisioned
-- out-of-band so it never enters this migration or a database trigger definition.
create or replace function public.dispatch_notification_push()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  hook_secret text;
  project_url text;
begin
  select decrypted_secret into hook_secret from vault.decrypted_secrets where name = 'mygroup_push_webhook_secret' limit 1;
  select decrypted_secret into project_url from vault.decrypted_secrets where name = 'mygroup_supabase_url' limit 1;
  if hook_secret is null or project_url is null then return new; end if;
  perform net.http_post(
    url := project_url || '/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-notification-webhook-secret', hook_secret),
    body := jsonb_build_object('type', 'INSERT', 'schema', 'public', 'table', 'notifications', 'record', to_jsonb(new)),
    timeout_milliseconds := 5000
  );
  return new;
end $$;
drop trigger if exists trg_dispatch_notification_push on public.notifications;
create trigger trg_dispatch_notification_push after insert on public.notifications
  for each row execute function public.dispatch_notification_push();

-- ===== Source: supabase/migrations/0025_native_push_tokens.sql =====
-- 0025: store platform-native FCM/APNs tokens for direct Supabase Edge Function delivery.
alter table public.devices
  add column if not exists native_push_token text,
  add column if not exists native_push_provider text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'devices_native_push_provider_check'
      and conrelid = 'public.devices'::regclass
  ) then
    alter table public.devices
      add constraint devices_native_push_provider_check
      check (native_push_provider is null or native_push_provider in ('fcm', 'apns'));
  end if;
end $$;

create unique index if not exists devices_native_push_token_uq
  on public.devices (native_push_token)
  where native_push_token is not null;

create index if not exists idx_devices_native_push_user
  on public.devices (user_id, native_push_provider)
  where native_push_token is not null;

-- ===== Source: supabase/migrations/0026_security_and_private_chat_media.sql =====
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
