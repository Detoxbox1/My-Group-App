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
