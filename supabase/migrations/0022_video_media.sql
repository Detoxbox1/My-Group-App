-- 0022: MP4/MOV uploads for Story and feed-post media.
-- Keep the current Free-plan ceiling: 50 MiB per media object.

update public.posts set media_type = 'image' where media_url is not null and media_type is null;
alter table public.posts drop constraint if exists posts_media_type_check;
alter table public.posts add constraint posts_media_type_check
  check (media_type is null or media_type in ('image', 'video'));
alter table public.posts drop constraint if exists posts_media_type_matches_url_check;
alter table public.posts add constraint posts_media_type_matches_url_check
  check ((media_url is null and media_type is null) or (media_url is not null and media_type is not null));

alter table public.stories add column if not exists media_type text;
update public.stories set media_type = 'image' where media_url is not null and media_type is null;
alter table public.stories drop constraint if exists stories_media_type_check;
alter table public.stories add constraint stories_media_type_check
  check (media_type is null or media_type in ('image', 'video'));
alter table public.stories drop constraint if exists stories_media_type_matches_url_check;
alter table public.stories add constraint stories_media_type_matches_url_check
  check ((media_url is null and media_type is null) or (media_url is not null and media_type is not null));

create or replace function public.get_stories()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(t) order by t.is_self desc, t.created_at desc), '[]'::jsonb)
  from (
    select
      s.id, s.author_id, s.content, s.media_url, s.media_type, s.voice_url,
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
revoke execute on function public.get_stories() from public, anon;
grant execute on function public.get_stories() to authenticated;

-- The existing media bucket is public by design for posts/stories. Extend only
-- its allowed content types and the per-object cap; keep all existing types.
update storage.buckets
set file_size_limit = 52428800,
    allowed_mime_types = array[
      'image/jpeg', 'image/png', 'image/webp',
      'audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/aac', 'audio/x-m4a',
      'video/mp4', 'video/quicktime'
    ]
where id = 'media';
