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
