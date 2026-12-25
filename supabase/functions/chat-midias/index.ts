import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';
import { matchesSignature, normalizeMime, validateMedia } from './rules.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const context = { ambito: z.enum(['interno', 'atendimento']), token: z.string().regex(/^[A-Za-z0-9_-]{32}$/).optional() };
const schema = z.discriminatedUnion('acao', [
  z.object({ ...context, acao: z.literal('preparar'), conversa_id: z.string().uuid(), tipo: z.enum(['image', 'audio', 'video']), mime_type: z.string().min(1).max(100), nome: z.string().trim().min(1).max(160), tamanho: z.number().int().positive(), duracao: z.number().finite().min(0).max(86400).nullable().optional() }).strict(),
  z.object({ ...context, acao: z.literal('confirmar'), id: z.string().uuid(), legenda: z.string().trim().max(2000).optional() }).strict(),
  z.object({ ...context, acao: z.literal('acessar'), id: z.string().uuid() }).strict(),
  z.object({ ...context, acao: z.literal('cancelar'), id: z.string().uuid() }).strict(),
]);
const headers = { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };
const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers });
async function readSmallJson(req: Request) {
  const reader = req.body?.getReader();
  if (!reader) throw new Error('Dados inválidos.');
  let length = 0; const parts: Uint8Array[] = [];
  try {
    for (;;) { const { done, value } = await reader.read(); if (done) break; length += value.length; if (length > 8192) throw new Error('Solicitação muito grande.'); parts.push(value); }
  } finally { await reader.cancel(); }
  const bytes = new Uint8Array(length); let offset = 0;
  for (const part of parts) { bytes.set(part, offset); offset += part.length; }
  return JSON.parse(new TextDecoder().decode(bytes));
}
async function firstBytes(url: string) {
  const response = await fetch(url, { headers: { Range: 'bytes=0-63' }, signal: AbortSignal.timeout(15000) });
  if (!response.ok || !response.body) throw new Error('Não foi possível verificar o arquivo.');
  const reader = response.body.getReader(); const bytes = new Uint8Array(64); let size = 0;
  try {
    while (size < 64) { const { done, value } = await reader.read(); if (done) break; const part = value.subarray(0, 64 - size); bytes.set(part, size); size += part.length; }
  } finally { await reader.cancel(); }
  return bytes.subarray(0, size);
}
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return reply({ error: 'Método inválido.' }, 405);
  try {
    const parsed = schema.safeParse(await readSmallJson(req));
    if (!parsed.success) return reply({ error: 'Dados inválidos.', campos: parsed.error.flatten().fieldErrors }, 400);
    const body = parsed.data;
    if (body.ambito === 'interno' && body.token) return reply({ error: 'O Chat Interno exige conta autenticada.' }, 400);
    const url = Deno.env.get('SUPABASE_URL')!;
    const key = Deno.env.get('SUPABASE_ANON_KEY')!;
    let client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    if (!body.token) {
      const authorization = req.headers.get('Authorization') || '';
      const bearer = authorization.replace(/^Bearer\s+/i, '');
      const { data, error } = await client.auth.getUser(bearer);
      if (error || !data.user) return reply({ error: 'Entre com uma conta autorizada para usar mídias.' }, 401);
      client = createClient(url, key, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
    }
    const storage = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
    const token = body.token ?? null;
    const args = { _ambito: body.ambito, _token: token };
    if (body.acao === 'preparar') {
      validateMedia(body.tipo, body.mime_type, body.tamanho, body.duracao);
      const { data, error } = await client.rpc('midia_preparar', { ...args, _conversa: body.conversa_id, _tipo: body.tipo, _mime: normalizeMime(body.mime_type), _nome: body.nome, _tamanho: body.tamanho, _duracao: body.duracao ?? null });
      if (error) return reply({ error: error.message }, 403);
      const signed = await storage.storage.from(data.bucket).createSignedUploadUrl(data.path, { upsert: false });
      if (signed.error) {
        await client.rpc('midia_cancelar', { ...args, _id: data.id });
        return reply({ error: 'Não foi possível preparar o envio.' }, 503);
      }
      return reply({ ...data, upload_token: signed.data.token });
    }
    if (body.acao === 'cancelar') {
      const { data, error } = await client.rpc('midia_cancelar', { ...args, _id: body.id });
      if (error) return reply({ error: error.message }, 403);
      const removed = await storage.storage.from(data.bucket).remove([data.path]);
      return reply({ cancelado: true, arquivo_removido: !removed.error });
    }
    const { data: media, error } = await client.rpc('midia_obter', { ...args, _id: body.id, _envio: body.acao === 'confirmar' });
    if (error) return reply({ error: error.message }, 403);
    if (body.acao === 'acessar') {
      const signed = await storage.storage.from(media.bucket).createSignedUrl(media.path, 60);
      if (signed.error) return reply({ error: 'Mídia indisponível.' }, 404);
      return reply({ id: media.id, tipo: media.tipo, nome: media.nome, tamanho: media.tamanho, duracao: media.duracao, mime_type: media.mime_type, url: signed.data.signedUrl, expires_in: 60 });
    }
    if (media.estado !== 'confirmado') {
      const signed = await storage.storage.from(media.bucket).createSignedUrl(media.path, 60);
      if (signed.error) return reply({ error: 'Envie o arquivo antes de confirmar.' }, 409);
      if (!matchesSignature(media.mime_type, await firstBytes(signed.data.signedUrl))) return reply({ error: 'O conteúdo do arquivo não corresponde ao formato informado.' }, 400);
      const validated = await storage.rpc('midia_validar', { _ambito: body.ambito, _id: body.id });
      if (validated.error) return reply({ error: validated.error.message }, 409);
    }
    const confirmed = await client.rpc('midia_confirmar', { ...args, _id: body.id, _legenda: body.legenda ?? '' });
    if (confirmed.error) return reply({ error: confirmed.error.message }, 403);
    return reply(confirmed.data);
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message : 'Não foi possível processar a mídia.' }, 400);
  }
});
