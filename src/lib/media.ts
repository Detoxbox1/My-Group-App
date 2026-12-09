import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { getSupabase as getSupabaseRaw } from '@/lib/supabase';

/** Non-null accessor: throws a friendly error when Supabase isn't configured. */
function getSupabase() {
  const s = getSupabaseRaw();
  if (!s) throw new Error('Supabase is not configured — check the app settings.');
  return s;
}

export type MediaKind = 'avatar' | 'cover';

const MIME_OK = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;

/** Open the gallery and return the picked image (or null). */
export async function pickImage(): Promise<{ uri: string; width: number; height: number } | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) return null;
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  if (result.canceled || !result.assets?.length) return null;
  const a = result.assets[0];
  return { uri: a.uri, width: a.width ?? 0, height: a.height ?? 0 };
}

/**
 * Re-encode the image (resizes + recompresses).
 * Re-encoding drops EXIF metadata, including GPS location — privacy by design.
 */
async function processImage(uri: string, w: number, h: number, kind: MediaKind): Promise<string> {
  const actions: NonNullable<Parameters<typeof ImageManipulator.manipulateAsync>[1]> = [];
  if (kind === 'avatar' && w > 0 && h > 0) {
    const side = Math.min(w, h);
    actions.push({
      crop: { originX: Math.round((w - side) / 2), originY: Math.round((h - side) / 2), width: side, height: side },
    });
    actions.push({ resize: { width: 512 } });
  } else {
    actions.push({ resize: { width: 1200 } });
  }
  const out = await ImageManipulator.manipulateAsync(uri, actions, {
    compress: 0.85,
    format: ImageManipulator.SaveFormat.JPEG,
    base64: false,
  });
  return out.uri;
}

/** Read a local/remote URI into raw bytes (web + native). */
async function uriToBytes(uri: string): Promise<ArrayBuffer> {
  try {
    const res = await fetch(uri);
    return await res.arrayBuffer();
  } catch {
    const FileSystem = await import('expo-file-system/legacy');
    const base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
    return base64ToBytes(base64);
  }
}

function base64ToBytes(b64: string): ArrayBuffer {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const lookup = new Uint8Array(256);
  for (let i = 0; i < chars.length; i++) lookup[chars.charCodeAt(i)] = i;
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, '');
  const bytes = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let p = 0;
  for (let i = 0; i + 1 < clean.length; i += 4) {
    const a = lookup[clean.charCodeAt(i)];
    const b = lookup[clean.charCodeAt(i + 1)];
    const c = lookup[clean.charCodeAt(i + 2)];
    const d = lookup[clean.charCodeAt(i + 3)];
    bytes[p++] = (a << 2) | (b >> 4);
    if (clean[i + 2] !== '=') bytes[p++] = ((b & 15) << 4) | (c >> 2);
    if (clean[i + 3] !== '=' && clean[i + 3] !== undefined) bytes[p++] = ((c & 3) << 6) | d;
  }
  return bytes.buffer;
}

/**
 * Pick, strip and upload a profile image to storage.
 * Path convention: {user_id}/{kind}/{timestamp}.jpg  (matches storage RLS).
 * Returns the public URL.
 */
export async function uploadProfileImage(kind: MediaKind, picked: { uri: string; width: number; height: number }): Promise<string> {
  const supabase = getSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not signed in.');

  const processedUri = await processImage(picked.uri, picked.width, picked.height, kind);
  const bytes = await uriToBytes(processedUri);
  if (bytes.byteLength > MAX_BYTES) throw new Error('Image is too large (max 5 MB).');
  if (bytes.byteLength === 0) throw new Error('Could not read the image. Try another one.');

  const path = `${user.id}/${kind}/${Date.now()}.jpg`;
  const { error } = await supabase.storage.from('media').upload(path, bytes, {
    contentType: 'image/jpeg',
    upsert: false,
  });
  if (error) throw new Error(error.message);

  const { data } = supabase.storage.from('media').getPublicUrl(path);
  return data.publicUrl;
}

export { MIME_OK };
