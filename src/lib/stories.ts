/**
 * Stories (mockup A) — create/delete, view marks, viewer list.
 * Rows come from the get_stories() RPC (see feed.ts fetchStories).
 * Audience is NOT per-story: story_visible() honours user_settings.story_privacy
 * (friends default), matching "Audience: Friends · Close friends later".
 */
import { getSupabase } from '@/lib/supabase';

function supabase() {
  const s = getSupabase();
  if (!s) throw new Error('Supabase is not configured — check the app settings.');
  return s;
}

export interface StoryViewerRow {
  viewer_id: string;
  created_at: string;
  profiles: { username: string; full_name: string; avatar_url: string | null } | null;
}

/** Insert a story. At least one of content/media/voice required (DB check). */
export async function createStory(input: {
  content?: string | null;
  mediaUrl?: string | null;
  mediaType?: 'image' | 'video' | null;
  voiceUrl?: string | null;
}): Promise<string> {
  const {
    data: { user },
  } = await supabase().auth.getUser();
  if (!user) throw new Error('Not signed in.');
  const content = input.content?.trim() || null;
  if (!content && !input.mediaUrl && !input.voiceUrl) {
    throw new Error('Add a photo, video, some text, or a voice note first.');
  }
  const { data, error } = await supabase()
    .from('stories')
    .insert({
      author_id: user.id,
      content,
      media_url: input.mediaUrl ?? null,
      media_type: input.mediaUrl ? (input.mediaType ?? 'image') : null,
      voice_url: input.voiceUrl ?? null,
    })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  return (data as { id: string }).id;
}

export async function deleteStory(storyId: string): Promise<void> {
  const { error } = await supabase().from('stories').delete().eq('id', storyId);
  if (error) throw new Error(error.message);
}

/** Mark a story seen (idempotent — repeat views don't double-count). */
export async function markStoryViewed(storyId: string): Promise<void> {
  const {
    data: { user },
  } = await supabase().auth.getUser();
  if (!user) return;
  const { error } = await supabase()
    .from('story_views')
    .upsert({ story_id: storyId, viewer_id: user.id }, { onConflict: 'story_id,viewer_id', ignoreDuplicates: true });
  // Duplicate marks are fine to swallow; anything else is non-fatal for viewing.
  if (error && !error.message.includes('duplicate')) return;
}

/** Viewer list for one story — only readable by the story's author (RLS). */
export async function getStoryViewers(storyId: string): Promise<StoryViewerRow[]> {
  // Two plain queries — an embedded `profiles:` join has proven fragile here.
  const { data: rows, error } = await supabase()
    .from('story_views')
    .select('viewer_id, created_at')
    .eq('story_id', storyId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  const views = (rows ?? []) as { viewer_id: string; created_at: string }[];
  if (views.length === 0) return [];
  const ids = [...new Set(views.map((v) => v.viewer_id))];
  const { data: profs, error: pErr } = await supabase()
    .from('profiles')
    .select('id, username, full_name, avatar_url')
    .in('id', ids);
  if (pErr) throw new Error(pErr.message);
  const byId = new Map((profs ?? []).map((p) => [p.id, p]));
  return views.map((v) => {
    const p = byId.get(v.viewer_id) as { username: string; full_name: string; avatar_url: string | null } | undefined;
    return {
      viewer_id: v.viewer_id,
      created_at: v.created_at,
      profiles: p ? { username: p.username, full_name: p.full_name, avatar_url: p.avatar_url } : null,
    };
  });
}

/** Read my story_privacy setting for the audience chip. */
export async function getMyStoryAudience(): Promise<'friends' | 'followers' | 'everyone'> {
  const {
    data: { user },
  } = await supabase().auth.getUser();
  if (!user) return 'friends';
  const { data } = await supabase()
    .from('user_settings')
    .select('story_privacy')
    .eq('user_id', user.id)
    .maybeSingle();
  const v = (data as { story_privacy?: string } | null)?.story_privacy;
  return v === 'everyone' || v === 'followers' ? v : 'friends';
}

export function audienceLabel(a: 'friends' | 'followers' | 'everyone'): string {
  return a === 'everyone' ? 'Everyone' : a === 'followers' ? 'Followers' : 'Friends';
}

/** "just now" / "12m ago" / "3h ago" — mockup A3 header copy. */
export function storyAgeLabel(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const h = Math.floor(mins / 60);
  return `${h}h ago`;
}
