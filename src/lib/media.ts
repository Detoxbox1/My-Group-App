import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { Platform } from 'react-native';

import { Upload } from 'tus-js-client';

import { base64ToBytes, bytesToBase64, stripVideoContainerMetadata } from '@/lib/video-privacy';
import { getSupabase } from '@/lib/supabase';

export interface PickedImage {
  uri: string;
  width: number;
  height: number;
}

export interface PickedVideo {
  uri: string;
  width: number;
  height: number;
  durationMs: number;
  sizeBytes: number;
  fileName: string;
  mimeType: 'video/mp4' | 'video/quicktime';
  metadataPrivacy: { removedBoxes: number; clearedTimestamps: number };
}

export const MAX_VIDEO_UPLOAD_BYTES = 50 * 1024 * 1024;
export const MAX_STORY_VIDEO_SECONDS = 60;
export const MAX_POST_VIDEO_SECONDS = 180;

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

async function readWebVideoDuration(file: File): Promise<number> {
  const objectUrl = URL.createObjectURL(file);
  try {
    return await new Promise<number>((resolve, reject) => {
      const element = document.createElement('video');
      element.preload = 'metadata';
      element.onloadedmetadata = () => resolve(element.duration * 1000);
      element.onerror = () => reject(new Error('Could not read the video duration.'));
      element.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** Pick a single MP4/MOV and enforce the requested duration + Free-plan size caps. */
export async function pickVideo(maxDurationSeconds: number): Promise<PickedVideo | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) throw new Error('Allow media-library access to choose a video.');

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['videos'],
    videoMaxDuration: maxDurationSeconds,
    allowsEditing: false,
    exif: false,
  });
  if (result.canceled || !result.assets?.length) return null;

  const asset = result.assets[0];
  const rawName = asset.fileName ?? asset.uri.split(/[?#]/)[0].split('/').pop() ?? 'video';
  const ext = rawName.split('.').pop()?.toLowerCase();
  const mime = asset.mimeType?.toLowerCase() ?? '';
  const isMp4 = ext === 'mp4' || mime === 'video/mp4';
  const isMov = ext === 'mov' || mime === 'video/quicktime' || mime === 'video/x-quicktime';
  if (!isMp4 && !isMov) throw new Error('Choose an MP4 or MOV video.');

  const mimeType: PickedVideo['mimeType'] = isMp4 ? 'video/mp4' : 'video/quicktime';
  const extension = isMp4 ? 'mp4' : 'mov';
  const durationMs = asset.duration == null
    ? (asset.file ? await readWebVideoDuration(asset.file) : null)
    : Platform.OS === 'web'
      ? asset.duration * 1000
      : asset.duration;
  if (durationMs === null || !Number.isFinite(durationMs) || durationMs <= 0) {
    throw new Error('Could not verify the video duration. Try another MP4 or MOV.');
  }
  if (durationMs > maxDurationSeconds * 1000) {
    throw new Error(`Videos can be up to ${maxDurationSeconds} seconds long.`);
  }

  let sizeBytes = asset.fileSize ?? asset.file?.size;
  if (sizeBytes == null) {
    try {
      const info = await FileSystem.getInfoAsync(asset.uri);
      sizeBytes = info.exists && 'size' in info ? info.size : undefined;
    } catch {
      sizeBytes = undefined;
    }
  }
  if (sizeBytes == null || !Number.isFinite(sizeBytes)) {
    throw new Error('Could not verify the video file size. Try another video.');
  }
  if (sizeBytes > MAX_VIDEO_UPLOAD_BYTES) {
    throw new Error('Videos must be 50 MB or smaller on the current storage plan.');
  }

  const fileName = `${Date.now()}.${extension}`;
  let sanitizedUri: string;
  let sanitizedSize: number;
  let metadataPrivacy: PickedVideo['metadataPrivacy'];

  try {
    let sourceBytes: Uint8Array;
    if (Platform.OS === 'web') {
      const source: Blob = asset.file instanceof Blob
        ? asset.file
        : await fetch(asset.uri).then((response) => {
            if (!response.ok) throw new Error('Could not read the selected video.');
            return response.blob();
          });
      sourceBytes = new Uint8Array(await source.arrayBuffer());
    } else {
      const encoded = await FileSystem.readAsStringAsync(asset.uri, { encoding: 'base64' });
      sourceBytes = base64ToBytes(encoded);
    }

    const scrubbed = stripVideoContainerMetadata(sourceBytes);
    metadataPrivacy = {
      removedBoxes: scrubbed.removedBoxes,
      clearedTimestamps: scrubbed.clearedTimestamps,
    };
    sanitizedSize = scrubbed.bytes.byteLength;

    if (Platform.OS === 'web') {
      const outputBuffer = new ArrayBuffer(scrubbed.bytes.byteLength);
      new Uint8Array(outputBuffer).set(scrubbed.bytes);
      sanitizedUri = URL.createObjectURL(new Blob([outputBuffer], { type: mimeType }));
    } else {
      const cache = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
      if (!cache) throw new Error('Private video processing is unavailable on this device.');
      sanitizedUri = `${cache}my-group-video-scrub-${fileName}`;
      await FileSystem.writeAsStringAsync(sanitizedUri, bytesToBase64(scrubbed.bytes), { encoding: 'base64' });
    }
  } catch (error) {
    throw new Error(`Could not safely remove embedded video metadata: ${error instanceof Error ? error.message : 'unsupported video container'}`);
  }

  if (sanitizedSize > MAX_VIDEO_UPLOAD_BYTES) {
    if (Platform.OS === 'web') URL.revokeObjectURL(sanitizedUri);
    else await FileSystem.deleteAsync(sanitizedUri, { idempotent: true }).catch(() => {});
    throw new Error('Processed videos must be 50 MB or smaller.');
  }

  return {
    uri: sanitizedUri,
    width: asset.width || 0,
    height: asset.height || 0,
    durationMs,
    sizeBytes: sanitizedSize,
    fileName,
    mimeType,
    metadataPrivacy,
  };
}

/** Release the privacy-scrubbed local copy once the composer is done with it. */
export async function releasePickedVideo(video: PickedVideo): Promise<void> {
  if (Platform.OS === 'web') {
    if (video.uri.startsWith('blob:')) URL.revokeObjectURL(video.uri);
    return;
  }
  if (!video.uri.includes('my-group-video-scrub-')) return;
  await FileSystem.deleteAsync(video.uri, { idempotent: true }).catch(() => {});
}

/** Upload a private chat attachment. The path is scoped to a conversation and uploader. */
async function uploadPrivateChatBlob(
  conversationId: string,
  userId: string,
  blob: Blob,
  contentType: string,
  extension: string,
): Promise<string> {
  const suffix = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const path = `${conversationId}/${userId}/${suffix}.${extension}`;
  const { error } = await supabase().storage.from('chat-media').upload(path, blob, {
    contentType,
    upsert: false,
  });
  if (error) throw new Error(error.message);
  return path;
}

/** Resolve a private object path to a short-lived URL using current membership RLS. */
export async function resolveChatMediaUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  // Legacy public media links remain readable for existing conversations. New uploads
  // are always private bucket paths and are signed only for a current member.
  if (/^https?:\/\//i.test(path)) return path;
  const { data, error } = await supabase().storage.from('chat-media').createSignedUrl(path, 60 * 60);
  if (error) throw new Error('This chat attachment is no longer available to your account.');
  return data.signedUrl;
}

export async function deletePrivateChatMedia(path: string | null): Promise<void> {
  if (!path || /^https?:\/\//i.test(path)) return;
  const { error } = await supabase().storage.from('chat-media').remove([path]);
  if (error) throw new Error(error.message);
}

/** Copy an authorized message attachment into the recipient conversation when forwarding. */
export async function copyChatMediaToConversation(
  sourcePath: string,
  targetConversationId: string,
  type: 'image' | 'voice',
): Promise<string> {
  const { data: { user }, error: authError } = await supabase().auth.getUser();
  if (authError) throw new Error(authError.message);
  if (!user) throw new Error('Not signed in.');
  const sourceUrl = await resolveChatMediaUrl(sourcePath);
  if (!sourceUrl) throw new Error('The attachment is no longer available.');
  const response = await fetch(sourceUrl);
  if (!response.ok) throw new Error('Could not access the attachment to forward it.');
  const blob = await response.blob();
  if (type === 'image') {
    const mime = blob.type.toLowerCase();
    const imageType = mime.includes('png') ? 'image/png' : mime.includes('webp') ? 'image/webp' : 'image/jpeg';
    const extension = imageType === 'image/png' ? 'png' : imageType === 'image/webp' ? 'webp' : 'jpg';
    return uploadPrivateChatBlob(targetConversationId, user.id, blob, imageType, extension);
  }
  const mime = blob.type.toLowerCase();
  const audioType = mime.includes('ogg') ? 'audio/ogg'
    : mime.includes('mpeg') ? 'audio/mpeg'
    : mime.includes('aac') ? 'audio/aac'
      : mime.includes('mp4') || mime.includes('m4a') ? 'audio/mp4'
        : 'audio/webm';
  const extension = audioType === 'audio/ogg' ? 'ogg'
    : audioType === 'audio/mpeg' ? 'mp3'
      : audioType === 'audio/aac' ? 'aac'
        : audioType === 'audio/mp4' ? 'm4a' : 'webm';
  return uploadPrivateChatBlob(targetConversationId, user.id, blob, audioType, extension);
}

/** Upload raw bytes to the public media bucket for non-chat content. */
async function uploadBlob(path: string, blob: Blob, contentType: string): Promise<string> {
  const s = supabase();
  const { error } = await s.storage.from('media').upload(path, blob, { contentType, upsert: true });
  if (error) throw new Error(error.message);
  return s.storage.from('media').getPublicUrl(path).data.publicUrl;
}

/**
 * Large video uploads use TUS so slow or interrupted connections can resume.
 * Supabase currently requires six-megabyte chunks; global and app-side caps
 * remain 50 MiB. Native FileSystem assets are passed as URI (not fetched into
 * memory); browsers pass the original File from the picker.
 */
async function uploadVideoResumable(path: string, video: PickedVideo): Promise<string> {
  const s = supabase();
  const {
    data: { session },
    error: sessionError,
  } = await s.auth.getSession();
  if (sessionError) throw new Error(sessionError.message);
  if (!session?.access_token) throw new Error('Your session expired. Sign in again to upload.');

  const projectRef = new URL(process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').hostname.split('.')[0];
  if (!projectRef) throw new Error('Supabase project URL is not configured.');
  const uploadData: File | { uri: string; name: string; type: string; size: number } =
    Platform.OS === 'web' && typeof File !== 'undefined'
      ? await (await fetch(video.uri)).blob().then((blob) => new File([blob], video.fileName, { type: video.mimeType }))
      : { uri: video.uri, name: video.fileName, type: video.mimeType, size: video.sizeBytes };

  await new Promise<void>((resolve, reject) => {
    const upload = new Upload(uploadData, {
      endpoint: `https://${projectRef}.storage.supabase.co/storage/v1/upload/resumable`,
      retryDelays: [0, 3000, 5000, 10000, 20000],
      headers: {
        authorization: `Bearer ${session.access_token}`,
        apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
        'x-upsert': 'true',
      },
      metadata: {
        bucketName: 'media',
        objectName: path,
        contentType: video.mimeType,
        cacheControl: '3600',
      },
      chunkSize: 6 * 1024 * 1024,
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      onError: reject,
      onSuccess: () => resolve(),
    });
    upload.start();
  });

  return s.storage.from('media').getPublicUrl(path).data.publicUrl;
}

/** Remove an unattached upload from this user's own public media folder. */
export async function deleteUploadedMedia(publicUrl: string | null): Promise<void> {
  if (!publicUrl) return;
  const s = supabase();
  let path = '';
  try {
    const parsed = new URL(publicUrl);
    const marker = '/storage/v1/object/public/media/';
    const markerAt = parsed.pathname.indexOf(marker);
    if (markerAt < 0) return;
    path = decodeURIComponent(parsed.pathname.slice(markerAt + marker.length));
  } catch {
    return;
  }
  if (!path) return;
  const { error } = await s.storage.from('media').remove([path]);
  if (error) throw new Error(error.message);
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

/** Feed video: up to 3 minutes and 50 MiB (the current Supabase Free cap). */
export async function uploadPostVideo(userId: string, video: PickedVideo): Promise<string> {
  if (video.sizeBytes > MAX_VIDEO_UPLOAD_BYTES) throw new Error('Videos must be 50 MB or smaller.');
  return uploadVideoResumable(`${userId}/post/${video.fileName}`, video);
}

/** Chat photo: private to conversation members; EXIF is already stripped by pickImage. */
export async function uploadChatImage(conversationId: string, userId: string, image: PickedImage): Promise<string> {
  const blob = await (await fetch(image.uri)).blob();
  return uploadPrivateChatBlob(conversationId, userId, blob, 'image/jpeg', 'jpg');
}

/** Group avatar/cover: {convId}/{kind}/{ts}.jpg. */
export async function uploadGroupImage(convId: string, kind: 'avatar' | 'cover', image: PickedImage): Promise<string> {
  const blob = await (await fetch(image.uri)).blob();
  return uploadBlob(`${convId}/${kind}/${Date.now()}.jpg`, blob, 'image/jpeg');
}

/** Voice note: stored privately and readable only by current conversation members. */
export async function uploadVoiceNote(
  conversationId: string,
  userId: string,
  localUri: string,
  ext: string,
): Promise<string> {
  const blob = await (await fetch(localUri)).blob();
  const mime = blob.type.toLowerCase();
  const audioType = mime.includes('ogg') ? 'audio/ogg'
    : mime.includes('mpeg') ? 'audio/mpeg'
      : mime.includes('aac') ? 'audio/aac'
        : mime.includes('mp4') || ext === 'm4a' ? 'audio/mp4'
          : 'audio/webm';
  const extension = audioType === 'audio/ogg' ? 'ogg'
    : audioType === 'audio/mpeg' ? 'mp3'
      : audioType === 'audio/aac' ? 'aac'
        : audioType === 'audio/mp4' ? 'm4a' : 'webm';
  return uploadPrivateChatBlob(conversationId, userId, blob, audioType, extension);
}

/** Story photo: {userId}/story/{ts}.jpg (own-folder storage policy). */
export async function uploadStoryImage(userId: string, image: PickedImage): Promise<string> {
  const blob = await (await fetch(image.uri)).blob();
  return uploadBlob(`${userId}/story/${Date.now()}.jpg`, blob, 'image/jpeg');
}

/** Story video: up to 60 seconds and 50 MiB (the current Supabase Free cap). */
export async function uploadStoryVideo(userId: string, video: PickedVideo): Promise<string> {
  if (video.sizeBytes > MAX_VIDEO_UPLOAD_BYTES) throw new Error('Videos must be 50 MB or smaller.');
  return uploadVideoResumable(`${userId}/story/${video.fileName}`, video);
}

/** Story voice note: {userId}/story/{ts}.{ext} (max 30 s enforced by the composer). */
export async function uploadStoryVoice(userId: string, localUri: string, ext: string): Promise<string> {
  const blob = await (await fetch(localUri)).blob();
  return uploadBlob(`${userId}/story/${Date.now()}.${ext}`, blob, blob.type || 'audio/webm');
}
