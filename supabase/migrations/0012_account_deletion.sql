-- 0012: Account deletion (Play "Delete account" requirement)
--
-- delete_my_account(): self-service full account wipe, SECURITY DEFINER:
--   * owner-handover / leave every group
--   * returns the user's chat-media storage paths so the app can purge them
--     via the Storage API (SQL deletion from storage.objects is blocked)
--   * tombstones messages that survive in friends' conversations
--   * deletes friendships, blocks, profile (cascades settings)
--   * deletes the auth user (cascades identities + sessions)
-- The app deletes chat-media files via the Storage API before/after calling.
-- Verified live end-to-end with a throwaway account.

create or replace function public.delete_my_account()
returns text[] language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v record;
  v_media text[];
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  -- collect media paths for the app to purge via the Storage API
  select coalesce(array_agg(media_url), '{}') into v_media
    from public.messages where sender_id = v_uid and media_url is not null;

  -- leave every conversation (handles owner handover + deletes empty groups)
  for v in select conversation_id from public.conversation_participants where user_id = v_uid loop
    perform public.leave_group(v.conversation_id);
  end loop;

  -- tombstone messages that survive in friends' conversations
  update public.messages
    set content = null, media_url = null, deleted_at = now()
    where sender_id = v_uid and deleted_at is null;

  delete from public.friendships
    where requester_id = v_uid or addressee_id = v_uid;
  delete from public.blocked_users
    where blocker_id = v_uid or blocked_id = v_uid;
  delete from public.profiles where id = v_uid;   -- cascades settings

  delete from auth.users where id = v_uid;        -- cascades identities

  return v_media;
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
