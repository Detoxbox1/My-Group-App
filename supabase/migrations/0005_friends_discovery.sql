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
