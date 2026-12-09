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
