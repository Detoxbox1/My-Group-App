#!/usr/bin/env node
/**
 * One-time cleanup for legacy chat attachments that were stored in the public
 * `media` bucket. Run only after applying migration 0026.
 *
 * Required environment:
 *   SUPABASE_URL=https://<project>.supabase.co
 *   SUPABASE_SERVICE_ROLE_KEY=<server-only service role key>
 *
 * The key is read only from the environment and is never printed or persisted.
 * Each object is copied to the private bucket, its message reference is changed,
 * then the old public object is deleted. Re-running is safe for rows not yet done.
 */
const projectUrl = process.env.SUPABASE_URL ?? process.env.EXPO_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!projectUrl || !serviceKey) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the environment.');
  process.exit(1);
}
const base = new URL(projectUrl);
if (base.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(base.hostname)) {
  console.error('Refusing non-HTTPS Supabase URL outside localhost.');
  process.exit(1);
}
const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` };
const pageSize = 500;
const publicMarker = '/storage/v1/object/public/media/';

function encodeObjectPath(path) {
  return path.split('/').map(encodeURIComponent).join('/');
}

async function api(path, init = {}) {
  const response = await fetch(new URL(path, base), {
    ...init,
    headers: { ...headers, ...(init.headers ?? {}) },
  });
  if (!response.ok) {
    const text = (await response.text()).slice(0, 300);
    throw new Error(`${init.method ?? 'GET'} ${path} failed (${response.status}): ${text}`);
  }
  return response;
}

let lastId = null;
let migrated = 0;
let skipped = 0;
while (true) {
  const query = new URLSearchParams({
    select: 'id,conversation_id,sender_id,media_url,media_type,deleted_at',
    media_type: 'in.(image,voice)',
    media_url: 'not.is.null',
    order: 'id.asc',
  });
  if (lastId) query.set('id', `gt.${lastId}`);
  const response = await api(`/rest/v1/messages?${query}`, {
    headers: { Range: `0-${pageSize - 1}`, 'Range-Unit': 'items' },
  });
  const rows = await response.json();
  if (!Array.isArray(rows) || rows.length === 0) break;
  lastId = rows.at(-1)?.id ?? lastId;

  for (const row of rows) {
    const value = typeof row.media_url === 'string' ? row.media_url : '';
    let oldPath = '';
    try {
      const parsed = new URL(value);
      const markerAt = parsed.pathname.indexOf(publicMarker);
      if (markerAt >= 0) oldPath = decodeURIComponent(parsed.pathname.slice(markerAt + publicMarker.length));
    } catch { /* not a URL */ }
    const parts = oldPath.split('/');
    if (!oldPath || parts.length < 3 || parts[0] !== row.sender_id || parts[1] !== 'chat') {
      skipped += 1;
      continue;
    }

    if (row.deleted_at) {
      await api(`/rest/v1/messages?id=eq.${encodeURIComponent(row.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ media_url: null, content: row.content ?? 'Message deleted' }),
      });
      await api('/storage/v1/object/media', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prefixes: [oldPath] }),
      });
      migrated += 1;
      console.log(`Removed legacy public attachment from deleted message ${row.id}.`);
      continue;
    }

    const download = await fetch(value);
    if (!download.ok) throw new Error(`Could not download legacy object for message ${row.id} (${download.status}).`);
    const blob = await download.blob();
    const sourceMime = (download.headers.get('content-type') || blob.type || '').toLowerCase();
    let contentType;
    let safeExtension;
    if (row.media_type === 'image') {
      contentType = sourceMime.includes('png') ? 'image/png' : sourceMime.includes('webp') ? 'image/webp' : 'image/jpeg';
      safeExtension = contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : 'jpg';
    } else {
      contentType = sourceMime.includes('ogg') ? 'audio/ogg'
        : sourceMime.includes('mpeg') ? 'audio/mpeg'
          : sourceMime.includes('aac') ? 'audio/aac'
            : sourceMime.includes('mp4') || sourceMime.includes('m4a') ? 'audio/mp4'
              : 'audio/webm';
      safeExtension = contentType === 'audio/ogg' ? 'ogg'
        : contentType === 'audio/mpeg' ? 'mp3'
          : contentType === 'audio/aac' ? 'aac'
            : contentType === 'audio/mp4' ? 'm4a' : 'webm';
    }
    const privatePath = `${row.conversation_id}/${row.sender_id}/${row.id}.${safeExtension}`;

    await api(`/storage/v1/object/chat-media/${encodeObjectPath(privatePath)}`, {
      method: 'POST',
      headers: { 'Content-Type': contentType, 'x-upsert': 'true' },
      body: blob,
    });
    await api(`/rest/v1/messages?id=eq.${encodeURIComponent(row.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ media_url: privatePath }),
    });
    await api('/storage/v1/object/media', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefixes: [oldPath] }),
    });
    migrated += 1;
    console.log(`Migrated private chat attachment for message ${row.id}.`);
  }

  offset += rows.length;
  if (rows.length < pageSize) break;
}
console.log(`Done. Migrated ${migrated} attachments; skipped ${skipped} non-legacy rows.`);
