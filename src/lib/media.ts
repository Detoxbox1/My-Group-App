import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';

import { getSupabase } from '@/lib/supabase';

export interface PickedImage {
  uri: string;
  width: number;
  height: number;
}

export type MediaKind = 'avatar' | 'cover';

function supabase() {
  const s = getSupabase();
  if (!s) throw new Error('Supabase is not configured — check the app settings.');
  return s;
}

/**
 * Pick a photo (library or camera) and RE-ENCODE it as JPEG.
 * Re-encoding strips EXIF metadata (GPS location, device info, timestamps)
 * and tames huge originals — the app's privacy rule for all uploads.
 */
export async function pickImage(source: 'library' | 'camera' = 'library'): Promise<PickedImage | null> {
  const perm =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    throw new Error('Permission needed — allow access in your device settings.');
  }

  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  if (result.canceled || !result.assets?.length) return null;

  const asset = result.assets[0];
  const width = Math.min(asset.width || 1600, 1600);
  const manipulated = await manipulateAsync(asset.uri, [{ resize: { width } }], {
    compress: 0.8,
    format: SaveFormat.JPEG,
  });
  // Convert to a stable data URL immediately — on web, picker/manipulator blob
  // URLs can be revoked ("revoked or released" image errors) before upload finishes.
  const stableUri = await new Promise<string>((resolve) => {
    fetch(manipulated.uri)
      .then((r) => r.blob())
      .then((blob) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => resolve(manipulated.uri);
        reader.readAsDataURL(blob);
      })
      .catch(() => resolve(manipulated.uri)); // native file:// URIs are stable as-is
  });
  return { uri: stableUri, width: manipulated.width, height: manipulated.height };
}

/** Upload raw bytes to the media bucket; returns the public URL. */
async function uploadBlob(path: string, blob: Blob, contentType: string): Promise<string> {
  const s = supabase();
  const { error } = await s.storage.from('media').upload(path, blob, { contentType, upsert: true });
  if (error) throw new Error(error.message);
  return s.storage.from('media').getPublicUrl(path).data.publicUrl;
}

/** Profile photo: {userId}/avatar|cover/{ts}.jpg (matches 0004 path convention). */
export async function uploadProfileImage(kind: MediaKind, image: PickedImage): Promise<string> {
  const s = supabase();
  const {
    data: { user },
  } = await s.auth.getUser();
  if (!user) throw new Error('Not signed in.');
  const blob = await (await fetch(image.uri)).blob();
  return uploadBlob(`${user.id}/${kind}/${Date.now()}.jpg`, blob, 'image/jpeg');
}

/** Feed post photo: {userId}/post/{ts}.jpg (own-folder storage policy). */
export async function uploadPostImage(userId: string, image: PickedImage): Promise<string> {
  const blob = await (await fetch(image.uri)).blob();
  return uploadBlob(`${userId}/post/${Date.now()}.jpg`, blob, 'image/jpeg');
}

/** Chat photo: {userId}/chat/{ts}.jpg (EXIF already stripped by pickImage). */
export async function uploadChatImage(userId: string, image: PickedImage): Promise<string> {
  const blob = await (await fetch(image.uri)).blob();
  return uploadBlob(`${userId}/chat/${Date.now()}.jpg`, blob, 'image/jpeg');
}

/** Group avatar/cover: {convId}/{kind}/{ts}.jpg. */
export async function uploadGroupImage(convId: string, kind: 'avatar' | 'cover', image: PickedImage): Promise<string> {
  const blob = await (await fetch(image.uri)).blob();
  return uploadBlob(`${convId}/${kind}/${Date.now()}.jpg`, blob, 'image/jpeg');
}

/** Voice note: {userId}/chat/{ts}.{ext}. */
export async function uploadVoiceNote(userId: string, localUri: string, ext: string): Promise<string> {
  const blob = await (await fetch(localUri)).blob();
  return uploadBlob(`${userId}/chat/${Date.now()}.${ext}`, blob, blob.type || 'audio/webm');
}

/** Story photo: {userId}/story/{ts}.jpg (own-folder storage policy). */
export async function uploadStoryImage(userId: string, image: PickedImage): Promise<string> {
  const blob = await (await fetch(image.uri)).blob();
  return uploadBlob(`${userId}/story/${Date.now()}.jpg`, blob, 'image/jpeg');
}

/** Story voice note: {userId}/story/{ts}.{ext} (max 30 s enforced by the composer). */
export async function uploadStoryVoice(userId: string, localUri: string, ext: string): Promise<string> {
  const blob = await (await fetch(localUri)).blob();
  return uploadBlob(`${userId}/story/${Date.now()}.${ext}`, blob, blob.type || 'audio/webm');
}
