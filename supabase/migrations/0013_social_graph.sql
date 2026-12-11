-- 0013: v1.5 social graph — follows, posts, likes, comments, polls, stories
-- B1 of the approved v1.5 mockups. Verified live with scripts/v15-probe.mjs.
-- Order matters: tables → helper functions → trigger functions → policies → triggers.

-- ============================== tables ==============================

create table public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  followed_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followed_id),
  check (follower_id <> followed_id)
);

create table public.polls (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles(id) on delete cascade,
  question text not null check (length(question) between 1 and 300),
  options text[] not null check (array_length(options, 1) between 2 and 4),
  multiple boolean not null default false,
  ends_at timestamptz not null,
  created_at timestamptz not null default now()
);

alter table public.messages
  add column if not exists poll_id uuid references public.polls(id) on delete set null;

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text,
  media_url text,
  media_type text check (media_type in ('image')),
  poll_id uuid references public.polls(id) on delete cascade,
  audience text not null default 'friends' check (audience in ('friends', 'followers')),
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  check (length(content) <= 4000),
  check (content is not null or media_url is not null or poll_id is not null)
);

create index posts_author_created_idx on public.posts (author_id, created_at desc);
create index posts_created_idx on public.posts (created_at desc);

create table public.post_likes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (length(content) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index post_comments_post_idx on public.post_comments (post_id, created_at);

create table public.poll_votes (
  poll_id uuid not null references public.polls(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  option_index smallint not null check (option_index between 0 and 7),
  created_at timestamptz not null default now(),
  primary key (poll_id, user_id, option_index)
);

create table public.stories (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text check (length(content) <= 500),
  media_url text,
  voice_url text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  check (content is not null or media_url is not null or voice_url is not null)
);

create index stories_author_idx on public.stories (author_id, created_at desc);

create table public.story_views (
  story_id uuid not null references public.stories(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (story_id, viewer_id)
);

-- ============================== helper functions ==============================
-- volatile JWT reader for policy checks — never cached across pooled requests
create or replace function public.jwt_uid()
returns uuid language sql volatile set search_path = public as $$
  select nullif(current_setting('request.jwt.claims', true)::jsonb->>'sub', '')::uuid
$$;


create or replace function public.is_following(other uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.follows
    where follower_id = auth.uid() and followed_id = other
  );
$$;

create or replace function public.post_visible(p_author uuid, p_audience text)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when p_author = auth.uid() then true
    when is_blocked_between(auth.uid(), p_author) then false
    when p_audience = 'friends' then are_friends(auth.uid(), p_author)
    when p_audience = 'followers'
      then are_friends(auth.uid(), p_author) or is_following(p_author)
    else false
  end;
$$;

create or replace function public.story_visible(p_author uuid, p_expires_at timestamptz)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when p_author = auth.uid() then true
    when p_expires_at <= now() then false
    when is_blocked_between(auth.uid(), p_author) then false
    else coalesce((
      select case s.story_privacy
        when 'everyone' then true
        when 'followers' then are_friends(auth.uid(), p_author) or is_following(p_author)
        else are_friends(auth.uid(), p_author)
      end
      from public.user_settings s where s.user_id = p_author
    ), are_friends(auth.uid(), p_author))
  end;
$$;

create or replace function public.poll_visible(p uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.polls pl
    where pl.id = p and (
      pl.creator_id = auth.uid()
      or exists (
        select 1 from public.posts po
        where po.poll_id = pl.id and public.post_visible(po.author_id, po.audience)
      )
      or exists (
        select 1 from public.messages m
        where m.poll_id = pl.id and public.is_conversation_member(m.conversation_id)
      )
    )
  );
$$;

-- ============================== trigger functions ==============================

create or replace function public.enforce_follow_rules()
returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if is_blocked_between(new.follower_id, new.followed_id) then
    raise exception 'user_blocked';
  end if;
  select count(*) into n from public.follows
    where follower_id = new.follower_id and created_at > now() - interval '1 day';
  if n >= 50 then raise exception 'rate_limited'; end if;
  return new;
end $$;

create or replace function public.auto_follow_friends()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'accepted' and (tg_op = 'INSERT' or old.status is distinct from 'accepted') then
    insert into public.follows (follower_id, followed_id)
      values (new.requester_id, new.addressee_id) on conflict do nothing;
    insert into public.follows (follower_id, followed_id)
      values (new.addressee_id, new.requester_id) on conflict do nothing;
  end if;
  return new;
end $$;

create or replace function public.post_delete_cleanup()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.poll_id is not null then
    delete from public.polls where id = old.poll_id;
  end if;
  return old;
end $$;

create or replace function public.enforce_post_rate()
returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  select count(*) into n from public.posts
    where author_id = new.author_id and created_at > now() - interval '1 day';
  if n >= 20 then raise exception 'rate_limited'; end if;
  return new;
end $$;

create or replace function public.enforce_comment_rate()
returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  select count(*) into n from public.post_comments
    where author_id = new.author_id and created_at > now() - interval '1 day';
  if n >= 60 then raise exception 'rate_limited'; end if;
  return new;
end $$;

create or replace function public.enforce_vote_rules()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_poll public.polls%rowtype;
begin
  select * into v_poll from public.polls where id = new.poll_id;
  if not found then raise exception 'poll_not_found'; end if;
  if v_poll.ends_at <= now() then raise exception 'poll_closed'; end if;
  if new.option_index >= array_length(v_poll.options, 1) then raise exception 'bad_option'; end if;
  if not public.poll_visible(new.poll_id) then raise exception 'poll_not_visible'; end if;
  if not v_poll.multiple then
    delete from public.poll_votes
      where poll_id = new.poll_id and user_id = new.user_id;
  end if;
  return new;
end $$;

create or replace function public.enforce_story_rate()
returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  select count(*) into n from public.stories
    where author_id = new.author_id and created_at > now() - interval '1 day';
  if n >= 20 then raise exception 'rate_limited'; end if;
  return new;
end $$;

-- ============================== policies ==============================

alter table public.follows enable row level security;
create policy "follows visible" on public.follows
  for select to authenticated using (true);
create policy "follow own" on public.follows
  for insert to authenticated
  with check (follower_id = public.jwt_uid() and not is_blocked_between(follower_id, followed_id));
create policy "unfollow own" on public.follows
  for delete to authenticated using (follower_id = auth.uid());

alter table public.polls enable row level security;
create policy "polls visible with content" on public.polls
  for select to authenticated using (public.poll_visible(id));
create policy "create own poll" on public.polls
  for insert to authenticated with check (creator_id = auth.uid());
create policy "edit own poll" on public.polls
  for update to authenticated using (creator_id = public.jwt_uid()) with check (creator_id = public.jwt_uid());
create policy "delete own poll" on public.polls
  for delete to authenticated using (creator_id = auth.uid());

alter table public.posts enable row level security;
create policy "posts visible" on public.posts
  for select to authenticated using (public.post_visible(author_id, audience));
create policy "create own post" on public.posts
  for insert to authenticated with check (author_id = auth.uid());
create policy "edit own post" on public.posts
  for update to authenticated using (author_id = public.jwt_uid()) with check (author_id = public.jwt_uid());
create policy "delete own post" on public.posts
  for delete to authenticated using (author_id = auth.uid());

alter table public.post_likes enable row level security;
create policy "likes visible" on public.post_likes
  for select to authenticated using (true);
create policy "like as self" on public.post_likes
  for insert to authenticated with check (
    user_id = public.jwt_uid() and exists (
      select 1 from public.posts p
      where p.id = post_id and public.post_visible(p.author_id, p.audience)
    )
  );
create policy "unlike own" on public.post_likes
  for delete to authenticated using (user_id = auth.uid());

alter table public.post_comments enable row level security;
create policy "comments visible" on public.post_comments
  for select to authenticated using (exists (
    select 1 from public.posts p
    where p.id = post_id and public.post_visible(p.author_id, p.audience)
  ));
create policy "comment as self" on public.post_comments
  for insert to authenticated with check (
    author_id = public.jwt_uid() and exists (
      select 1 from public.posts p
      where p.id = post_id and public.post_visible(p.author_id, p.audience)
    )
  );
create policy "delete own or on own post" on public.post_comments
  for delete to authenticated using (
    author_id = auth.uid() or exists (
      select 1 from public.posts p where p.id = post_id and p.author_id = auth.uid()
    )
  );

alter table public.poll_votes enable row level security;
create policy "votes visible" on public.poll_votes
  for select to authenticated using (public.poll_visible(poll_id));
create policy "vote as self" on public.poll_votes
  for insert to authenticated with check (user_id = auth.uid());
create policy "unvote own" on public.poll_votes
  for delete to authenticated using (user_id = public.jwt_uid());

alter table public.stories enable row level security;
create policy "stories visible" on public.stories
  for select to authenticated using (public.story_visible(author_id, expires_at));
create policy "create own story" on public.stories
  for insert to authenticated with check (author_id = auth.uid());
create policy "delete own story" on public.stories
  for delete to authenticated using (author_id = public.jwt_uid());

alter table public.story_views enable row level security;
create policy "view own marks + own story counts" on public.story_views
  for select to authenticated using (
    viewer_id = auth.uid() or exists (
      select 1 from public.stories s where s.id = story_id and s.author_id = auth.uid()
    )
  );
create policy "mark story viewed" on public.story_views
  for insert to authenticated with check (viewer_id = auth.uid());

-- ============================== triggers ==============================

create trigger follow_rules before insert on public.follows
  for each row execute function public.enforce_follow_rules();
create trigger friendship_auto_follow after insert or update of status on public.friendships
  for each row execute function public.auto_follow_friends();
create trigger post_cleanup after delete on public.posts
  for each row execute function public.post_delete_cleanup();
create trigger post_rate before insert on public.posts
  for each row execute function public.enforce_post_rate();
create trigger comment_rate before insert on public.post_comments
  for each row execute function public.enforce_comment_rate();
create trigger vote_rules before insert on public.poll_votes
  for each row execute function public.enforce_vote_rules();
create trigger story_rate before insert on public.stories
  for each row execute function public.enforce_story_rate();

-- ============================== feed / story RPCs ==============================

create or replace function public.get_feed(p_limit int default 20, p_offset int default 0)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
  from (
    select
      p.id, p.content, p.media_url, p.media_type, p.audience,
      p.author_id, p.created_at, p.edited_at,
      pr.username, pr.full_name, pr.avatar_url,
      (select count(*)::int from public.post_likes l where l.post_id = p.id) as like_count,
      (select count(*)::int from public.post_comments c where c.post_id = p.id) as comment_count,
      exists (select 1 from public.post_likes l where l.post_id = p.id and l.user_id = auth.uid()) as liked_by_me,
      case when p.poll_id is null then null else (
        select jsonb_build_object(
          'id', pl.id,
          'question', pl.question,
          'options', to_jsonb(pl.options),
          'multiple', pl.multiple,
          'ends_at', pl.ends_at,
          'open', pl.ends_at > now(),
          'vote_counts', coalesce((
            select jsonb_agg(jsonb_build_object('option_index', x.option_index, 'count', x.c) order by x.option_index)
            from (
              select v.option_index, count(*)::int c
              from public.poll_votes v where v.poll_id = pl.id
              group by v.option_index
            ) x
          ), '[]'::jsonb),
          'my_votes', coalesce((
            select jsonb_agg(v.option_index order by v.option_index)
            from public.poll_votes v where v.poll_id = pl.id and v.user_id = auth.uid()
          ), '[]'::jsonb)
        )
        from public.polls pl where pl.id = p.poll_id
      ) end as poll
    from public.posts p
    join public.profiles pr on pr.id = p.author_id
    where public.post_visible(p.author_id, p.audience)
    order by p.created_at desc
    limit greatest(least(p_limit, 50), 1) offset greatest(p_offset, 0)
  ) t;
$$;

create or replace function public.get_stories()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(t) order by t.is_self desc, t.created_at desc), '[]'::jsonb)
  from (
    select
      s.id, s.author_id, s.content, s.media_url, s.voice_url,
      s.created_at, s.expires_at,
      pr.username, pr.full_name, pr.avatar_url,
      (s.author_id = auth.uid()) as is_self,
      case when s.author_id = auth.uid()
        then (select count(*)::int from public.story_views v where v.story_id = s.id)
        else null
      end as view_count
    from public.stories s
    join public.profiles pr on pr.id = s.author_id
    where public.story_visible(s.author_id, s.expires_at)
      and s.expires_at > now()
    order by s.created_at desc
    limit 100
  ) t;
$$;

revoke execute on function public.get_feed(int, int) from public, anon;
grant execute on function public.get_feed(int, int) to authenticated;
revoke execute on function public.get_stories() from public, anon;
grant execute on function public.get_stories() to authenticated;
revoke execute on function public.is_following(uuid) from public, anon;
grant execute on function public.is_following(uuid) to authenticated;

-- backfill: friendships accepted before this migration get mutual follows too
insert into public.follows (follower_id, followed_id)
  select requester_id, addressee_id from public.friendships where status = 'accepted'
  on conflict do nothing;
insert into public.follows (follower_id, followed_id)
  select addressee_id, requester_id from public.friendships where status = 'accepted'
  on conflict do nothing;

-- ======================= policy hotfixes for v1 tables =======================
-- poll_votes: own votes always visible (also required for PostgREST
-- INSERT .. RETURNING, which re-checks rows against SELECT policies)
drop policy if exists "votes visible" on public.poll_votes;
drop policy if exists "view votes on visible polls" on public.poll_votes;
create policy "view votes on visible polls" on public.poll_votes
  for select to authenticated
  using (
    user_id = public.jwt_uid()
    or exists (
      select 1 from public.polls p
      where p.id = poll_id and public.poll_visible(p.id)
    )
  );

-- conversations: creator can always see own rows (same RETURNING requirement)
drop policy if exists "conversations_select_members" on public.conversations;
create policy "conversations_select_members" on public.conversations
  for select to authenticated
  using (public.is_conversation_member(id) or created_by = public.jwt_uid());

-- conversations: allow self-created rows (default deny previously required the
-- create_group RPC for every insert; direct inserts are safe with this check)
create policy "conversations_insert_self" on public.conversations
  for insert to authenticated with check (created_by = public.jwt_uid());

-- conversation_participants: users can add THEMSELVES (join flows), admins add others.
-- The Phase-2 policy allowed admins only, which blocked self-joins via REST.
drop policy if exists "participants_manage_by_admins" on public.conversation_participants;
create policy "participants_manage_by_admins" on public.conversation_participants
  for insert to authenticated
  with check (user_id = public.jwt_uid() or public.is_group_admin(conversation_id));

-- own membership rows must be visible to their owner (RETURNING requirement)
drop policy if exists "participants_select_members" on public.conversation_participants;
create policy "participants_select_members" on public.conversation_participants
  for select to authenticated
  using (user_id = public.jwt_uid() or public.is_conversation_member(conversation_id));
