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
