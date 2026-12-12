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
