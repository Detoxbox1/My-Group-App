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
