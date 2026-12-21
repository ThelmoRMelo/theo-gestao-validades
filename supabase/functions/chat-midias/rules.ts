export const MAX_MEDIA_BYTES = 20 * 1024 * 1024;
export const MIME_TYPES = {
  image: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
  audio: ['audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/webm', 'audio/wav', 'audio/x-wav'],
  video: ['video/mp4', 'video/webm', 'video/quicktime'],
} as const;
export type MediaType = keyof typeof MIME_TYPES;
export function normalizeMime(mime: string) { return mime.split(';')[0].trim().toLowerCase(); }
export function validateMedia(type: MediaType, mime: string, size: number, duration?: number | null) {
  if (!Object.prototype.hasOwnProperty.call(MIME_TYPES, type) || !(MIME_TYPES[type] as readonly string[]).includes(normalizeMime(mime))) throw new Error('Formato de mídia inválido.');
  if (!Number.isSafeInteger(size) || size < 1 || size > MAX_MEDIA_BYTES) throw new Error('O arquivo deve ter até 20 MB e não pode estar vazio.');
  if (duration != null && (!Number.isFinite(duration) || duration < 0 || duration > 86400)) throw new Error('Duração inválida.');
}
// Container signatures are a format sanity check, not antivirus or a codec guarantee.
export function matchesSignature(mime: string, bytes: Uint8Array) {
  const at = (offset: number, text: string) => [...text].every((char, i) => bytes[offset + i] === char.charCodeAt(0));
  const starts = (...values: number[]) => values.every((value, i) => bytes[i] === value);
  const mp4 = at(4, 'ftyp');
  const webm = starts(0x1a, 0x45, 0xdf, 0xa3);
  switch (normalizeMime(mime)) {
    case 'image/jpeg': return starts(0xff, 0xd8, 0xff);
    case 'image/png': return starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
    case 'image/gif': return at(0, 'GIF87a') || at(0, 'GIF89a');
    case 'image/webp': return at(0, 'RIFF') && at(8, 'WEBP');
    case 'audio/wav': case 'audio/x-wav': return at(0, 'RIFF') && at(8, 'WAVE');
    case 'audio/mpeg': return at(0, 'ID3') || (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
    case 'audio/aac': return bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xf6) === 0xf0;
    case 'audio/ogg': return at(0, 'OggS');
    case 'audio/webm': case 'video/webm': return webm;
    case 'audio/mp4': case 'video/mp4': return mp4;
    case 'video/quicktime': return mp4 || ['moov', 'mdat', 'wide', 'free'].some(atom => at(4, atom));
    default: return false;
  }
}
