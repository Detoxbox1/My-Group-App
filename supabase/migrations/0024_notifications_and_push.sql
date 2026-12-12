-- 0024: durable in-app notifications plus database-triggered Expo push dispatch.
create extension if not exists pg_net with schema extensions;
create unique index if not exists devices_expo_push_token_uq
  on public.devices (expo_push_token) where expo_push_token is not null;

-- Notifications are private to their recipient. Users may read, mark read, or delete their own rows.
drop policy if exists "notifications_delete_own" on public.notifications;
create policy "notifications_delete_own" on public.notifications
  for delete to authenticated using (user_id = auth.uid());

-- Realtime powers unread badges and live list updates.
do $$
begin
  if exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) is false then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

create or replace function public.create_user_notification(
  p_user_id uuid,
  p_actor_id uuid,
  p_type text,
  p_entity_id uuid,
  p_body text,
  p_category text
)
returns void
language plpgsql security definer set search_path = public
as $$
declare enabled boolean;
begin
  if p_user_id is null or p_actor_id is null or p_user_id = p_actor_id then return; end if;
  select case p_category
    when 'friends' then notify_friends
    when 'posts' then notify_posts
    when 'messages' then notify_messages
    when 'groups' then notify_groups
    else false
  end into enabled
  from public.user_settings where user_id = p_user_id;
  if coalesce(enabled, false) is not true then return; end if;

  insert into public.notifications (user_id, actor_id, type, entity_id, body)
  values (p_user_id, p_actor_id, p_type, p_entity_id, left(p_body, 240));
end;
$$;
revoke all on function public.create_user_notification(uuid, uuid, text, uuid, text, text) from public, anon, authenticated;

create or replace function public.notify_friendship_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'pending' then
    perform public.create_user_notification(new.addressee_id, new.requester_id, 'friend_request', new.id, 'Sent you a friend request', 'friends');
  end if;
  return new;
end $$;
drop trigger if exists trg_notify_friendship_insert on public.friendships;
create trigger trg_notify_friendship_insert after insert on public.friendships
  for each row execute function public.notify_friendship_insert();

create or replace function public.notify_friendship_accept()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'pending' and new.status = 'accepted' then
    perform public.create_user_notification(new.requester_id, new.addressee_id, 'friend_accept', new.id, 'Accepted your friend request', 'friends');
  end if;
  return new;
end $$;
drop trigger if exists trg_notify_friendship_accept on public.friendships;
create trigger trg_notify_friendship_accept after update of status on public.friendships
  for each row execute function public.notify_friendship_accept();

create or replace function public.notify_new_follow()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.create_user_notification(new.followed_id, new.follower_id, 'follow', new.follower_id, 'Started following you', 'friends');
  return new;
end $$;
drop trigger if exists trg_notify_new_follow on public.follows;
create trigger trg_notify_new_follow after insert on public.follows
  for each row execute function public.notify_new_follow();

create or replace function public.notify_post_like()
returns trigger language plpgsql security definer set search_path = public as $$
declare owner_id uuid;
begin
  select author_id into owner_id from public.posts where id = new.post_id;
  perform public.create_user_notification(owner_id, new.user_id, 'post_like', new.post_id, 'Liked your post', 'posts');
  return new;
end $$;
drop trigger if exists trg_notify_post_like on public.post_likes;
create trigger trg_notify_post_like after insert on public.post_likes
  for each row execute function public.notify_post_like();

create or replace function public.notify_post_comment()
returns trigger language plpgsql security definer set search_path = public as $$
declare owner_id uuid;
begin
  select author_id into owner_id from public.posts where id = new.post_id;
  perform public.create_user_notification(owner_id, new.author_id, 'post_comment', new.post_id, 'Commented on your post', 'posts');
  return new;
end $$;
drop trigger if exists trg_notify_post_comment on public.post_comments;
create trigger trg_notify_post_comment after insert on public.post_comments
  for each row execute function public.notify_post_comment();

create or replace function public.notify_poll_vote()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  owner_id uuid;
  post_id uuid;
begin
  select creator_id into owner_id from public.polls where id = new.poll_id;
  select id into post_id from public.posts where poll_id = new.poll_id order by created_at desc limit 1;
  perform public.create_user_notification(owner_id, new.user_id, 'poll_vote', coalesce(post_id, new.poll_id), 'Voted in your poll', 'posts');
  return new;
end $$;
drop trigger if exists trg_notify_poll_vote on public.poll_votes;
create trigger trg_notify_poll_vote after insert on public.poll_votes
  for each row execute function public.notify_poll_vote();

create or replace function public.notify_message_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  convo public.conversations%rowtype;
  recipient uuid;
  notification_type text;
  notification_category text;
  safe_body text;
begin
  select * into convo from public.conversations where id = new.conversation_id;
  if not found then return new; end if;
  if convo.type = 'group' then
    notification_type := 'group_message';
    notification_category := 'groups';
    safe_body := 'New message in ' || coalesce(convo.title, 'your group');
  else
    notification_type := 'message';
    notification_category := 'messages';
    safe_body := 'Sent you a message';
  end if;

  for recipient in
    select cp.user_id
    from public.conversation_participants cp
    where cp.conversation_id = new.conversation_id
      and cp.user_id <> new.sender_id
      and not cp.muted
  loop
    perform public.create_user_notification(recipient, new.sender_id, notification_type, new.conversation_id, safe_body, notification_category);
  end loop;
  return new;
end $$;
drop trigger if exists trg_notify_message_insert on public.messages;
create trigger trg_notify_message_insert after insert on public.messages
  for each row when (new.deleted_at is null) execute function public.notify_message_insert();

create or replace function public.notify_group_invite()
returns trigger language plpgsql security definer set search_path = public as $$
declare group_name text;
begin
  select title into group_name from public.conversations where id = new.conversation_id;
  perform public.create_user_notification(new.invitee_id, new.inviter_id, 'group_invite', new.conversation_id, 'Invited you to ' || coalesce(group_name, 'a group'), 'groups');
  return new;
end $$;
drop trigger if exists trg_notify_group_invite on public.group_invites;
create trigger trg_notify_group_invite after insert on public.group_invites
  for each row when (new.status = 'pending') execute function public.notify_group_invite();

create or replace function public.notify_join_request()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  group_name text;
  admin_id uuid;
begin
  select title into group_name from public.conversations where id = new.conversation_id;
  for admin_id in
    select cp.user_id from public.conversation_participants cp
    where cp.conversation_id = new.conversation_id and cp.role in ('owner', 'admin') and cp.user_id <> new.user_id
  loop
    perform public.create_user_notification(admin_id, new.user_id, 'join_request', new.conversation_id, 'Requested to join ' || coalesce(group_name, 'your group'), 'groups');
  end loop;
  return new;
end $$;
drop trigger if exists trg_notify_join_request on public.join_requests;
create trigger trg_notify_join_request after insert on public.join_requests
  for each row execute function public.notify_join_request();

-- Push dispatch is asynchronous and uses a Vault-stored shared secret. The secret is provisioned
-- out-of-band so it never enters this migration or a database trigger definition.
create or replace function public.dispatch_notification_push()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  hook_secret text;
  project_url text;
begin
  select decrypted_secret into hook_secret from vault.decrypted_secrets where name = 'mygroup_push_webhook_secret' limit 1;
  select decrypted_secret into project_url from vault.decrypted_secrets where name = 'mygroup_supabase_url' limit 1;
  if hook_secret is null or project_url is null then return new; end if;
  perform net.http_post(
    url := project_url || '/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-notification-webhook-secret', hook_secret),
    body := jsonb_build_object('type', 'INSERT', 'schema', 'public', 'table', 'notifications', 'record', to_jsonb(new)),
    timeout_milliseconds := 5000
  );
  return new;
end $$;
drop trigger if exists trg_dispatch_notification_push on public.notifications;
create trigger trg_dispatch_notification_push after insert on public.notifications
  for each row execute function public.dispatch_notification_push();
