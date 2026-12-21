import { describe, expect, it } from 'vitest';
import { MAX_MEDIA_BYTES, matchesSignature, normalizeMime, validateMedia } from '../../supabase/functions/chat-midias/rules';

describe('regras do pacote de mídias dos dois chats', () => {
  it('aceita imagens, áudios/músicas, voz gravada e vídeos', () => {
    for (const [type, mime] of [['image', 'image/jpeg'], ['audio', 'audio/mpeg'], ['audio', 'audio/webm;codecs=opus'], ['video', 'video/mp4']] as const) {
      expect(() => validateMedia(type, mime, 1024)).not.toThrow();
    }
  });
  it('limita arquivos a 20 MB sem aceitar vazio', () => {
    expect(() => validateMedia('video', 'video/mp4', MAX_MEDIA_BYTES)).not.toThrow();
    expect(() => validateMedia('video', 'video/mp4', MAX_MEDIA_BYTES + 1)).toThrow();
    expect(() => validateMedia('image', 'image/png', 0)).toThrow();
  });
  it('rejeita tipo diferente, HTML e executáveis', () => {
    expect(() => validateMedia('image', 'video/mp4', 100)).toThrow();
    expect(() => validateMedia('image', 'text/html', 100)).toThrow();
    expect(() => validateMedia('video', 'application/octet-stream', 100)).toThrow();
  });
  it('normaliza codecs dos gravadores sem trocar o tipo de mídia', () => {
    expect(normalizeMime(' Audio/WebM; codecs=opus ')).toBe('audio/webm');
    expect(() => validateMedia('audio', 'audio/webm;codecs=opus', 500, 15)).not.toThrow();
  });
  it('recusa durações inválidas', () => {
    for (const duration of [-1, Infinity, NaN, 86401]) expect(() => validateMedia('audio', 'audio/mpeg', 20, duration)).toThrow();
  });
  it('não aceita texto disfarçado como imagem, áudio ou vídeo', () => {
    const html = new TextEncoder().encode('<script>alert(1)</script>');
    for (const mime of ['image/jpeg', 'image/png', 'audio/mpeg', 'video/mp4', 'video/webm']) expect(matchesSignature(mime, html)).toBe(false);
  });
  it('reconhece formatos de imagem, áudio e vídeo pelo cabeçalho', () => {
    expect(matchesSignature('image/png', new Uint8Array([137,80,78,71,13,10,26,10]))).toBe(true);
    expect(matchesSignature('audio/mpeg', new TextEncoder().encode('ID3'))).toBe(true);
    expect(matchesSignature('audio/webm', new Uint8Array([0x1a,0x45,0xdf,0xa3]))).toBe(true);
    expect(matchesSignature('video/mp4', new Uint8Array([0,0,0,24,102,116,121,112]))).toBe(true);
    expect(matchesSignature('video/mp4', new Uint8Array([137,80,78,71,13,10,26,10]))).toBe(false);
  });
});
