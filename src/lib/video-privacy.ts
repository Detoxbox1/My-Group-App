/**
 * Best-effort, lossless privacy scrub for MP4/MOV (ISO-BMFF) containers.
 * Keeps encoded audio/video bytes and file offsets intact while removing
 * common container metadata boxes and neutralizing creation/modification dates.
 * Codec-level SEI and opaque vendor data are outside this scrubber's scope.
 */
export interface VideoPrivacyResult {
  bytes: Uint8Array;
  removedBoxes: number;
  clearedTimestamps: number;
}

interface Box {
  start: number;
  end: number;
  headerSize: number;
  type: string;
}

const CONTAINERS = new Set([
  'moov', 'trak', 'mdia', 'minf', 'stbl', 'edts', 'dinf', 'mvex',
  'moof', 'traf', 'mfra', 'ipro', 'sinf', 'schi',
]);
const DROP_TYPES = new Set(['udta', 'meta', 'XMP_', 'prft', 'emsg']);
const XMP_UUID = 'be7acfcb97a942e89c71999491e3afac';
const UTF8 = new TextEncoder();

function readU32(bytes: Uint8Array, offset: number): number {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(offset, false);
}

function readBox(bytes: Uint8Array, start: number, limit: number): Box {
  if (start + 8 > limit) throw new Error('The selected video has an invalid MP4/MOV container.');
  let size = readU32(bytes, start);
  const type = String.fromCharCode(bytes[start + 4], bytes[start + 5], bytes[start + 6], bytes[start + 7]);
  let headerSize = 8;
  if (size === 1) {
    if (start + 16 > limit) throw new Error('The selected video has an invalid extended media box.');
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const wideSize = view.getBigUint64(start + 8, false);
    if (wideSize > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('The selected video is too large to process safely.');
    size = Number(wideSize);
    headerSize = 16;
  } else if (size === 0) {
    size = limit - start;
  }
  if (size < headerSize || start + size > limit) {
    throw new Error('The selected video has a truncated or malformed MP4/MOV box.');
  }
  if (type === 'uuid' && size < headerSize + 16) {
    throw new Error('The selected video has an invalid UUID metadata box.');
  }
  return { start, end: start + size, headerSize, type };
}

function containsAscii(bytes: Uint8Array, start: number, end: number, needles: string[]): boolean {
  const scanEnd = Math.min(end, start + 64 * 1024);
  let text = '';
  for (let i = start; i < scanEnd; i += 1) text += String.fromCharCode(bytes[i]).toLowerCase();
  return needles.some((needle) => text.includes(needle));
}

function isXmpUuid(bytes: Uint8Array, box: Box): boolean {
  const uuidStart = box.start + box.headerSize;
  const uuid = Array.from(bytes.subarray(uuidStart, uuidStart + 16), (n) => n.toString(16).padStart(2, '0')).join('');
  if (uuid === XMP_UUID) return true;
  return containsAscii(bytes, uuidStart + 16, box.end, [
    '<x:xmpmeta', '<rdf:rdf', 'http://ns.adobe.com/xap/1.0/',
    'gpslatitude', 'gpslongitude', 'com.apple.quicktime.location',
  ]);
}

function replaceWithFree(bytes: Uint8Array, box: Box): void {
  bytes.fill(0, box.start + box.headerSize, box.end);
  bytes[box.start + 4] = 0x66; // f
  bytes[box.start + 5] = 0x72; // r
  bytes[box.start + 6] = 0x65; // e
  bytes[box.start + 7] = 0x65; // e
}

function clearMovieDates(bytes: Uint8Array, box: Box): number {
  const body = box.start + box.headerSize;
  if (body + 4 > box.end) throw new Error('The selected video has an invalid movie header.');
  const version = bytes[body];
  const timestampBytes = version === 1 ? 8 : 4;
  const start = body + 4;
  const end = start + timestampBytes * 2;
  if (end > box.end) throw new Error('The selected video has an incomplete movie timestamp.');
  bytes.fill(0, start, end);
  return 1;
}

/** Strip common GPS/device/date metadata without re-encoding the user's video. */
export function stripVideoContainerMetadata(input: Uint8Array): VideoPrivacyResult {
  if (input.byteLength < 16) throw new Error('The selected video is too small to process.');
  const bytes = input.slice();
  let removedBoxes = 0;
  let clearedTimestamps = 0;
  let sawFtyp = false;
  let sawMoov = false;

  const walk = (start: number, limit: number): void => {
    let offset = start;
    while (offset < limit) {
      const box = readBox(bytes, offset, limit);
      if (box.type === 'ftyp') sawFtyp = true;
      if (box.type === 'moov') sawMoov = true;

      const drop = DROP_TYPES.has(box.type) || (box.type === 'uuid' && isXmpUuid(bytes, box));
      if (drop) {
        replaceWithFree(bytes, box);
        removedBoxes += 1;
      } else if (box.type === 'mvhd' || box.type === 'tkhd' || box.type === 'mdhd') {
        clearedTimestamps += clearMovieDates(bytes, box);
      } else if (CONTAINERS.has(box.type)) {
        walk(box.start + box.headerSize, box.end);
      }
      offset = box.end;
    }
    if (offset !== limit) throw new Error('The selected video has an invalid MP4/MOV box layout.');
  };

  walk(0, bytes.byteLength);
  if (!sawFtyp || !sawMoov) throw new Error('Choose a valid MP4 or MOV video with a movie header.');
  return { bytes, removedBoxes, clearedTimestamps };
}

/** Read/write a byte array as base64 without Node-only Buffer APIs. */
export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, Math.min(i + chunkSize, bytes.length)));
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function textToBytes(text: string): Uint8Array {
  return UTF8.encode(text);
}
