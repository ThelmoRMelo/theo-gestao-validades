import { supabase } from '@/integrations/supabase/client';

export type MediaScope = 'interno' | 'atendimento';
export type ChatMediaType = 'image' | 'audio' | 'video';

export interface ChatMediaAccess {
  id: string;
  tipo: ChatMediaType;
  nome: string;
  tamanho: number;
  duracao?: number | null;
  mime_type: string;
  url: string;
  expires_in: number;
}

interface PreparedMedia {
  id: string;
  bucket: string;
  path: string;
  upload_token: string;
}

const MAX_MEDIA_BYTES = 20 * 1024 * 1024;
const URL_CACHE_TTL_MS = 50_000;
const allowedMime: Record<ChatMediaType, readonly string[]> = {
  image: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
  audio: ['audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/webm', 'audio/wav', 'audio/x-wav'],
  video: ['video/mp4', 'video/webm', 'video/quicktime'],
};
const extensionMime: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', oga: 'audio/ogg',
  webm: 'audio/webm', wav: 'audio/wav', mp4: 'video/mp4', mov: 'video/quicktime',
};

function getType(mime: string): ChatMediaType | null {
  if (allowedMime.image.includes(mime)) return 'image';
  if (allowedMime.audio.includes(mime)) return 'audio';
  if (allowedMime.video.includes(mime)) return 'video';
  return null;
}

function resolveFile(file: File): { file: File; tipo: ChatMediaType } {
  const extension = file.name.split('.').pop()?.toLowerCase() || '';
  const mime = (file.type || extensionMime[extension] || '').split(';')[0].trim().toLowerCase();
  const tipo = getType(mime);
  if (!tipo) throw new Error('Formato de mídia não aceito. Escolha uma imagem, áudio ou vídeo compatível.');
  if (!file.size || file.size > MAX_MEDIA_BYTES) throw new Error('O arquivo deve ter até 20 MB e não pode estar vazio.');
  return { file: file.type === mime ? file : new File([file], file.name, { type: mime, lastModified: file.lastModified }), tipo };
}

export async function comprimirImagem(file: File): Promise<File> {
  if (!['image/jpeg', 'image/png'].includes(file.type)) return file;

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = objectUrl;
    await image.decode();
    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
    if (file.size <= 1024 * 1024 && scale === 1) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, file.type, 0.8));
    if (!blob || (scale === 1 && blob.size >= file.size)) return file;
    return new File([blob], file.name, { type: file.type, lastModified: file.lastModified });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function withToken(ambito: MediaScope, token?: string): { ambito: MediaScope; token?: string } {
  return { ambito, ...(ambito === 'atendimento' && token ? { token } : {}) };
}

async function cancelarEnvio(ambito: MediaScope, token: string | undefined, id: string) {
  try {
    await supabase.functions.invoke('chat-midias', { body: { ...withToken(ambito, token), acao: 'cancelar', id } });
  } catch {
    // Preserva o erro original do envio.
  }
}

export async function prepararEEnviarMidia(
  ambito: MediaScope,
  conversaId: string,
  sourceFile: File,
  options: { token?: string; duracao?: number | null; legenda?: string } = {},
): Promise<{ id: string; media_id: string }> {
  const resolved = resolveFile(sourceFile);
  const file = resolved.tipo === 'image' ? await comprimirImagem(resolved.file) : resolved.file;
  if (file.size > MAX_MEDIA_BYTES) throw new Error('O arquivo deve ter até 20 MB.');

  const common = withToken(ambito, options.token);
  const { data: prep, error: prepErr } = await supabase.functions.invoke<PreparedMedia>('chat-midias', {
    body: {
      ...common,
      acao: 'preparar',
      conversa_id: conversaId,
      tipo: resolved.tipo,
      mime_type: file.type,
      nome: file.name || `gravacao_${Date.now()}.webm`,
      tamanho: file.size,
      duracao: options.duracao ?? null,
    },
  });
  if (prepErr || !prep?.id) {
    throw new Error(prepErr?.message || 'Não foi possível preparar o envio da mídia.');
  }
  if (!prep.bucket || !prep.path || !prep.upload_token) {
    await cancelarEnvio(ambito, options.token, prep.id);
    throw new Error('Não foi possível preparar o envio da mídia.');
  }

  let confirmed = false;
  try {
    const { error: uploadErr } = await supabase.storage
      .from(prep.bucket)
      .uploadToSignedUrl(prep.path, prep.upload_token, file, { contentType: file.type, upsert: false });
    if (uploadErr) throw uploadErr;

    const { data: conf, error: confErr } = await supabase.functions.invoke<{ id: string; media_id: string }>('chat-midias', {
      body: {
        ...common,
        acao: 'confirmar',
        id: prep.id,
        ...(options.legenda?.trim() ? { legenda: options.legenda.trim().slice(0, 2000) } : {}),
      },
    });
    if (confErr || !conf?.media_id) throw new Error(confErr?.message || 'Não foi possível confirmar o envio da mídia.');
    confirmed = true;
    return { id: conf.id || prep.id, media_id: conf.media_id };
  } catch (error) {
    if (!confirmed) await cancelarEnvio(ambito, options.token, prep.id);
    throw error;
  }
}

const accessCache = new Map<string, { data: ChatMediaAccess; expiresAt: number }>();

export async function obterUrlMidia(ambito: MediaScope, id: string, token?: string, atualizar = false): Promise<ChatMediaAccess> {
  const cacheKey = `${ambito}:${token || ''}:${id}`;
  const cached = accessCache.get(cacheKey);
  if (!atualizar && cached && cached.expiresAt > Date.now()) return cached.data;
  if (atualizar) accessCache.delete(cacheKey);

  const { data, error } = await supabase.functions.invoke<ChatMediaAccess>('chat-midias', {
    body: { ...withToken(ambito, token), acao: 'acessar', id },
  });
  if (error || !data?.url) throw new Error(error?.message || 'Não foi possível abrir esta mídia.');
  accessCache.set(cacheKey, { data, expiresAt: Date.now() + URL_CACHE_TTL_MS });
  return data;
}
