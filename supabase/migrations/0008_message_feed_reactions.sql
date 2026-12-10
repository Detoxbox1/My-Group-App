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
