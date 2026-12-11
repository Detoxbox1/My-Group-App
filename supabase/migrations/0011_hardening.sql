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
