import { describe, expect, it, vi } from 'vitest';
import { CAPA_MAX_BYTES, linkCapa, prepararCapa } from './atendimentoCapa';
import { previewHtml } from '../../supabase/functions/atendimento-preview/presentation';

describe('capas dos atendimentos', () => {
  it('mantém o segredo exclusivamente no fragmento, fora da URL pública', () => {
    const token = 'segredo_de_32_caracteres_do_chat_1';
    const url = new URL(linkCapa('https://cloud.example', 'chat-id', token, 'imagem-versao'));
    expect(url.hash).toBe(`#${token}`);
    expect(url.searchParams.get('v')).toBe('imagem-versao');
    expect(url.origin + url.pathname + url.search).not.toContain(token);
  });
  it('usa o nome padrão quando o nome exclusivo e o banner não são informados', () => {
    const html = previewHtml(null, 'https://example.com?id=1', null, 'https://example.com/atendimento/sala');
    expect(html).toContain('<title>Atendimento ThéoGestão</title>');
    expect(html).not.toContain('og:image');
    expect(html).toContain('target+hash');
  });
  it('mostra apenas a capa pública e escapa o nome exclusivo no HTML', () => {
    const html = previewHtml('<script>nome</script>', 'https://example.com?id=1', 'https://example.com?id=1&img=1', 'https://example.com/atendimento/sala');
    expect(html).toContain('&lt;script&gt;nome&lt;/script&gt;');
    expect(html).not.toContain('<script>nome</script>');
    expect(html).toContain('og:image');
  });
  it('recusa arquivos que não são imagens compatíveis', async () => {
    await expect(prepararCapa(new File(['x'], 'video.mp4', { type: 'video/mp4' }))).rejects.toThrow('JPG, PNG ou WebP');
  });
  it('recusa banner que continua acima de 300 KB após compressão', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width: 2000, height: 1000, close: vi.fn() }));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ fillRect: vi.fn(), drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(callback => callback(new Blob([new Uint8Array(CAPA_MAX_BYTES + 1)])));
    try { await expect(prepararCapa(new File(['x'], 'banner.png', { type: 'image/png' }))).rejects.toThrow('300 KB'); }
    finally { vi.restoreAllMocks(); vi.unstubAllGlobals(); }
  });
});