-- ============================================================
-- 0004 — Storage: user media (avatars & covers)
-- Path convention: {user_id}/{kind}/{timestamp}.jpg
--   e.g. 2c058017-…/avatar/1702110000000.jpg
-- Read: public (avatars are public by design).
-- Write: only inside the caller's own folder (RLS on storage.objects).
-- Client re-encodes images before upload (EXIF/location stripped).
-- ============================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "media public read" on storage.objects;
create policy "media public read" on storage.objects
  for select using (bucket_id = 'media');

drop policy if exists "media insert own folder" on storage.objects;
create policy "media insert own folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "media update own" on storage.objects;
create policy "media update own" on storage.objects
  for update to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "media delete own" on storage.objects;
create policy "media delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);

-- ============================================================
-- Public friend counter (profile screens show "N Friends")
-- SECURITY DEFINER so users can see each other's counts without
-- being able to read the underlying friendship rows.
-- ============================================================
create or replace function public.friend_count(target uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::int
  from public.friendships
  where status = 'accepted'
    and (requester_id = target or addressee_id = target);
$$;

revoke execute on function public.friend_count(uuid) from public;
grant execute on function public.friend_count(uuid) to authenticated;
