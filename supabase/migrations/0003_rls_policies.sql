-- My Group — 0003: Row Level Security
-- Priority order from PLAN.md §19: messages → blocks → participants → groups → notifications.
-- Every private table is locked to authenticated users; writes are scoped to owners/members.

alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.friendships enable row level security;
alter table public.blocked_users enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.messages enable row level security;
alter table public.message_reactions enable row level security;
alter table public.group_invites enable row level security;
alter table public.devices enable row level security;
alter table public.notifications enable row level security;
alter table public.reports enable row level security;

-- ============ PROFILES ============
-- Visible to any authenticated user unless blocked either way (search needs this).
create policy "profiles_select_unless_blocked" on public.profiles
  for select to authenticated
  using (not public.is_blocked_between(auth.uid(), id));

create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());
-- insert happens only via handle_new_user trigger (security definer) — no client insert policy.

-- ============ USER SETTINGS ============
create policy "settings_select_own" on public.user_settings
  for select to authenticated using (user_id = auth.uid());
create policy "settings_update_own" on public.user_settings
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ============ FRIENDSHIPS ============
create policy "friendships_select_participants" on public.friendships
  for select to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());

create policy "friendships_insert_request" on public.friendships
  for insert to authenticated
  with check (
    requester_id = auth.uid()
    and not public.is_blocked_between(auth.uid(), addressee_id)
  );

create policy "friendships_update_participants" on public.friendships
  for update to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid())
  with check (requester_id = auth.uid() or addressee_id = auth.uid());

create policy "friendships_delete_participants" on public.friendships
  for delete to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());

-- ============ BLOCKS ============
create policy "blocks_select_own" on public.blocked_users
  for select to authenticated using (blocker_id = auth.uid());
create policy "blocks_insert_own" on public.blocked_users
  for insert to authenticated
  with check (blocker_id = auth.uid() and blocked_id <> auth.uid());
create policy "blocks_delete_own" on public.blocked_users
  for delete to authenticated using (blocker_id = auth.uid());

-- ============ CONVERSATIONS ============
create policy "conversations_select_members" on public.conversations
  for select to authenticated using (public.is_conversation_member(id));
-- inserts go through security-definer RPCs (start_private_conversation / create_group)

create policy "conversations_update_group_admins" on public.conversations
  for update to authenticated
  using (
    type = 'group'
    and exists (
      select 1 from conversation_participants p
      where p.conversation_id = id and p.user_id = auth.uid()
        and p.role in ('owner', 'admin')
    )
  );

-- ============ PARTICIPANTS ============
create policy "participants_select_members" on public.conversation_participants
  for select to authenticated using (public.is_conversation_member(conversation_id));

-- Owner/admin manages group membership.
create policy "participants_manage_by_admins" on public.conversation_participants
  for insert to authenticated
  with check (
    exists (
      select 1 from conversation_participants me
      where me.conversation_id = conversation_participants.conversation_id
        and me.user_id = auth.uid() and me.role in ('owner', 'admin')
    )
  );

create policy "participants_update_self_or_admin" on public.conversation_participants
  for update to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from conversation_participants me
      where me.conversation_id = conversation_participants.conversation_id
        and me.user_id = auth.uid() and me.role in ('owner', 'admin')
    )
  );

create policy "participants_delete_self_or_admin" on public.conversation_participants
  for delete to authenticated
  using (
    user_id = auth.uid() -- leave group
    or exists (
      select 1 from conversation_participants me
      where me.conversation_id = conversation_participants.conversation_id
        and me.user_id = auth.uid() and me.role in ('owner', 'admin')
    )
  );

-- ============ MESSAGES ============
create policy "messages_select_members" on public.messages
  for select to authenticated
  using (public.is_conversation_member(conversation_id));

create policy "messages_insert_members" on public.messages
  for insert to authenticated
  with check (
    sender_id = auth.uid()
    and public.is_conversation_member(conversation_id)
    and deleted_at is null
  );

create policy "messages_update_sender_only" on public.messages
  for update to authenticated
  using (sender_id = auth.uid())
  with check (sender_id = auth.uid());

-- ============ REACTIONS ============
create policy "reactions_select_members" on public.message_reactions
  for select to authenticated
  using (
    exists (
      select 1 from messages m
      where m.id = message_id and public.is_conversation_member(m.conversation_id)
    )
  );

create policy "reactions_insert_own" on public.message_reactions
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from messages m
      where m.id = message_id and public.is_conversation_member(m.conversation_id)
    )
  );

create policy "reactions_delete_own" on public.message_reactions
  for delete to authenticated using (user_id = auth.uid());

-- ============ GROUP INVITES ============
create policy "invites_select_involved" on public.group_invites
  for select to authenticated
  using (
    inviter_id = auth.uid() or invitee_id = auth.uid()
    or public.is_conversation_member(conversation_id)
  );

create policy "invites_insert_members" on public.group_invites
  for insert to authenticated
  with check (
    inviter_id = auth.uid() and public.is_conversation_member(conversation_id)
  );

create policy "invites_update_invitee" on public.group_invites
  for update to authenticated
  using (invitee_id = auth.uid()) with check (invitee_id = auth.uid());

-- ============ DEVICES ============
create policy "devices_select_own" on public.devices
  for select to authenticated using (user_id = auth.uid());
create policy "devices_insert_own" on public.devices
  for insert to authenticated with check (user_id = auth.uid());
create policy "devices_update_own" on public.devices
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "devices_delete_own" on public.devices
  for delete to authenticated using (user_id = auth.uid());

-- ============ NOTIFICATIONS ============
create policy "notifications_select_own" on public.notifications
  for select to authenticated using (user_id = auth.uid());
create policy "notifications_update_own" on public.notifications
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
-- inserts via triggers/functions (security definer) — no client insert policy.

-- ============ REPORTS ============
create policy "reports_insert_own" on public.reports
  for insert to authenticated
  with check (reporter_id = auth.uid());

create policy "reports_select_own_or_admin" on public.reports
  for select to authenticated
  using (
    reporter_id = auth.uid()
    or exists (select 1 from profiles p where p.id = auth.uid() and p.is_admin)
  );

create policy "reports_update_admin" on public.reports
  for update to authenticated
  using (exists (select 1 from profiles p where p.id = auth.uid() and p.is_admin));
