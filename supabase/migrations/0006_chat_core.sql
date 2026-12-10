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
