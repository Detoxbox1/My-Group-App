-- B4 F2: complete public group preview without exposing chat message contents.
alter table public.conversations add column if not exists rules text;

create or replace function public.update_group_rules(conv uuid, p_rules text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_group_admin(conv) then raise exception 'admin_only'; end if;
  update public.conversations
    set rules = nullif(left(trim(coalesce(p_rules, '')), 1200), '')
    where id = conv and type = 'group';
end $$;

revoke execute on function public.update_group_rules(uuid, text) from public, anon;
grant execute on function public.update_group_rules(uuid, text) to authenticated;

-- Keep discovery public and privacy-limited: only expose public-group metadata,
-- friend faces for the signed-in viewer, and an activity timestamp (never message text).
create or replace function public.discover_groups(
  p_search text default null, p_category text default null, p_limit int default 20
) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
  from (
    select
      c.id, c.title, c.description, c.avatar_url, c.cover_url, c.rules, c.category,
      (select count(*)::int from public.conversation_participants cp where cp.conversation_id = c.id) as member_count,
      (select count(*)::int from public.conversation_participants cp
        where cp.conversation_id = c.id and public.are_friends(auth.uid(), cp.user_id)
      ) as friend_count,
      (select coalesce(jsonb_agg(jsonb_build_object(
          'full_name', fm.full_name, 'username', fm.username, 'avatar_url', fm.avatar_url
        )), '[]'::jsonb)
        from (
          select pr.full_name, pr.username, pr.avatar_url
          from public.conversation_participants cp
          join public.profiles pr on pr.id = cp.user_id
          where cp.conversation_id = c.id and public.are_friends(auth.uid(), cp.user_id)
          order by cp.joined_at
          limit 3
        ) fm
      ) as friend_members,
      (select max(m.created_at) from public.messages m where m.conversation_id = c.id) as last_activity_at
    from public.conversations c
    where c.type = 'group' and c.privacy = 'public'
      and (p_category is null or c.category = p_category)
      and (p_search is null or c.title ilike '%' || p_search || '%'
           or coalesce(c.description, '') ilike '%' || p_search || '%')
    order by member_count desc
    limit greatest(least(p_limit, 50), 1)
  ) t;
$$;

revoke execute on function public.discover_groups(text, text, int) from public, anon;
grant execute on function public.discover_groups(text, text, int) to authenticated;
