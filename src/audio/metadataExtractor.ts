export interface ExtractedMetadata {
  title?: string;
  artist?: string;
  album?: string;
  coverUrl?: string;
}

const SUPPORTED_EXT = /\.(mp3|wav|ogg|oga|opus|flac|m4a|aac|webm)$/i;

export function isSupportedAudioFile(file: File): boolean {
  if (file.type && file.type.startsWith('audio/')) return true;
  return SUPPORTED_EXT.test(file.name);
}

export function cleanFileTitle(filename: string): string {
  return filename
    .replace(/\.[^.]+$/, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function readSynchsafeInt(view: DataView, offset: number): number {
  return (
    ((view.getUint8(offset) & 0x7f) << 21) |
    ((view.getUint8(offset + 1) & 0x7f) << 14) |
    ((view.getUint8(offset + 2) & 0x7f) << 7) |
    (view.getUint8(offset + 3) & 0x7f)
  );
}

function decodeTextFrame(bytes: Uint8Array): string {
  if (bytes.length < 2) return '';
  const encoding = bytes[0];
  const payload = bytes.subarray(1);
  try {
    let text = '';
    if (encoding === 0) {
      text = new TextDecoder('iso-8859-1').decode(payload);
    } else if (encoding === 1) {
      text = new TextDecoder('utf-16').decode(payload);
    } else if (encoding === 2) {
      text = new TextDecoder('utf-16be').decode(payload);
    } else {
      text = new TextDecoder('utf-8').decode(payload);
    }
    return text.replace(/\0/g, '').trim();
  } catch {
    return '';
  }
}

function parseId3v2(buffer: ArrayBuffer): ExtractedMetadata {
  const meta: ExtractedMetadata = {};
  if (buffer.byteLength < 10) return meta;
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  if (bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) {
    return meta;
  }

  const version = bytes[3];
  const tagSize = Math.min(readSynchsafeInt(view, 6) + 10, buffer.byteLength);
  let offset = 10;

  // Skip extended header if flagged
  const flags = bytes[5];
  if ((flags & 0x40) !== 0 && offset + 4 <= tagSize) {
    const extSize = version === 4 ? readSynchsafeInt(view, offset) : view.getUint32(offset);
    offset += extSize + (version === 3 ? 4 : 0);
  }

  while (offset + 10 <= tagSize) {
    const id = String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
    if (!/^[A-Z0-9]{4}$/.test(id)) break;
    const frameSize =
      version === 4 ? readSynchsafeInt(view, offset + 4) : view.getUint32(offset + 4);
    if (frameSize <= 0 || offset + 10 + frameSize > tagSize) break;
    const frameData = bytes.subarray(offset + 10, offset + 10 + frameSize);

    if (id === 'TIT2') {
      meta.title = decodeTextFrame(frameData) || meta.title;
    } else if (id === 'TPE1') {
      meta.artist = decodeTextFrame(frameData) || meta.artist;
    } else if (id === 'TALB') {
      meta.album = decodeTextFrame(frameData) || meta.album;
    } else if (id === 'APIC' && !meta.coverUrl) {
      const mimeEnd = frameData.indexOf(0, 1);
      if (mimeEnd > 1) {
        const mime = new TextDecoder('iso-8859-1').decode(frameData.subarray(1, mimeEnd)) || 'image/jpeg';
        // Skip picture type byte (mimeEnd + 1), then null-terminated description
        const enc = frameData[0];
        let descEnd = mimeEnd + 2;
        if (enc === 1 || enc === 2) {
          while (descEnd + 1 < frameData.length && !(frameData[descEnd] === 0 && frameData[descEnd + 1] === 0)) {
            descEnd += 2;
          }
          descEnd += 2;
        } else {
          while (descEnd < frameData.length && frameData[descEnd] !== 0) {
            descEnd += 1;
          }
          descEnd += 1;
        }
        if (descEnd < frameData.length) {
          const imgBytes = frameData.subarray(descEnd);
          const blob = new Blob([imgBytes], { type: mime });
          meta.coverUrl = URL.createObjectURL(blob);
        }
      }
    }

    offset += 10 + frameSize;
  }

  return meta;
}

function parseFlacVorbis(buffer: ArrayBuffer): ExtractedMetadata {
  const meta: ExtractedMetadata = {};
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 8 || bytes[0] !== 0x66 || bytes[1] !== 0x4c || bytes[2] !== 0x61 || bytes[3] !== 0x43) {
    return meta;
  }
  const view = new DataView(buffer);
  let off = 4;
  let last = false;
  while (!last && off + 4 <= bytes.length) {
    const header = bytes[off];
    last = (header & 0x80) !== 0;
    const type = header & 0x7f;
    const len = (bytes[off + 1] << 16) | (bytes[off + 2] << 8) | bytes[off + 3];
    off += 4;
    if (off + len > bytes.length) break;

    if (type === 4 && len >= 8) {
      // VORBIS_COMMENT
      let p = off;
      const vendorLen = view.getUint32(p, true);
      p += 4 + vendorLen;
      if (p + 4 <= off + len) {
        const count = view.getUint32(p, true);
        p += 4;
        const dec = new TextDecoder('utf-8');
        for (let i = 0; i < count && p + 4 <= off + len; i++) {
          const cLen = view.getUint32(p, true);
          p += 4;
          if (p + cLen > off + len) break;
          const str = dec.decode(bytes.subarray(p, p + cLen));
          p += cLen;
          const eq = str.indexOf('=');
          if (eq > 0) {
            const key = str.slice(0, eq).toUpperCase();
            const val = str.slice(eq + 1).trim();
            if (key === 'TITLE' && val) meta.title = val;
            else if (key === 'ARTIST' && val) meta.artist = val;
            else if (key === 'ALBUM' && val) meta.album = val;
          }
        }
      }
    } else if (type === 6 && len > 32 && !meta.coverUrl) {
      // PICTURE
      let p = off + 4;
      const mimeLen = view.getUint32(p, false);
      p += 4;
      const mime = new TextDecoder('iso-8859-1').decode(bytes.subarray(p, p + mimeLen)) || 'image/jpeg';
      p += mimeLen;
      const descLen = view.getUint32(p, false);
      p += 4 + descLen + 16;
      if (p + 4 <= off + len) {
        const dataLen = view.getUint32(p, false);
        p += 4;
        if (p + dataLen <= off + len) {
          meta.coverUrl = URL.createObjectURL(new Blob([bytes.subarray(p, p + dataLen)], { type: mime }));
        }
      }
    }
    off += len;
  }
  return meta;
}

/** Extracts title, artist, album, and embedded cover art purely in-browser without uploading anything. */
export async function extractAudioMetadata(file: File): Promise<ExtractedMetadata> {
  try {
    // Only read first 2 MB (covers virtually all ID3v2 / FLAC metadata & cover art headers)
    const slice = file.slice(0, 2 * 1024 * 1024);
    const buffer = await slice.arrayBuffer();
    const id3 = parseId3v2(buffer);
    if (id3.title || id3.artist || id3.coverUrl) return id3;
    const flac = parseFlacVorbis(buffer);
    return flac;
  } catch {
    return {};
  }
}

export function probeAudioDuration(url: string): Promise<number> {
  return new Promise((resolve) => {
    const el = document.createElement('audio');
    el.preload = 'metadata';
    const done = (d: number) => {
      el.removeAttribute('src');
      el.load();
      resolve(Number.isFinite(d) && d > 0 ? d : 0);
    };
    el.onloadedmetadata = () => done(el.duration);
    el.onerror = () => done(0);
    el.src = url;
  });
}
