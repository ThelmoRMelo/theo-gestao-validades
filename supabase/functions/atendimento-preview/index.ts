import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { previewHtml } from './presentation.ts';

const APP = 'https://theo-gestao-validades.lovable.app';
const bucket = 'atendimento-banners';
const schema = z.object({ nome: z.string().min(2).max(80), telefone: z.string().max(25), observacoes: z.string().max(500), titulo: z.string().max(100), banner: z.string().max(400000).nullable() }).strict();
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const base = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(base, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  if (req.method === 'POST') {
    const authorization = req.headers.get('Authorization') || '';
    const userClient = createClient(base, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authorization } } });
    const { data: auth, error: authError } = await userClient.auth.getUser();
    if (authError || !auth.user) return json({ error: 'Entre com a conta autorizada da Central.' }, 401);
    const { error: denied } = await userClient.rpc('atd_operador', { _operador: auth.user.id });
    if (denied) return json({ error: 'Acesso restrito aos atendentes autorizados.' }, 403);
    let path: string | null = null;
    try {
      // Bound the body while streaming; Content-Length alone is not trustworthy.
      const reader = req.body?.getReader();
      if (!reader) return json({ error: 'Dados inválidos.' }, 400);
      const chunks: Uint8Array[] = []; let length = 0;
      while (true) { const { done, value } = await reader.read(); if (done) break; length += value.byteLength; if (length > 410000) { await reader.cancel(); return json({ error: 'O banner deve ter até 300 KB.' }, 413); } chunks.push(value); }
      const raw = new Uint8Array(length); let offset = 0; for (const chunk of chunks) { raw.set(chunk, offset); offset += chunk.length; }
      const body = schema.safeParse(JSON.parse(new TextDecoder().decode(raw)));
      if (!body.success) return json({ error: 'Confira os campos do atendimento.' }, 400);
      const { nome, telefone, observacoes, titulo, banner } = body.data;
      if (banner) {
        if (!/^[A-Za-z0-9+/]+={0,2}$/.test(banner)) return json({ error: 'Imagem inválida.' }, 400);
        const bytes = Uint8Array.from(atob(banner), c => c.charCodeAt(0));
        if (bytes.length > 300000 || bytes.length < 4 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255 || bytes.at(-2) !== 255 || bytes.at(-1) !== 217) return json({ error: 'Selecione um banner JPEG de até 300 KB.' }, 400);
        path = `${auth.user.id}/${crypto.randomUUID()}.jpg`;
        const { error } = await admin.storage.from(bucket).upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
        if (error) throw new Error('Não foi possível salvar o banner. Tente novamente.');
      }
      const { data, error } = await userClient.rpc('atd_criar_com_capa', { _operador: auth.user.id, _nome: nome, _telefone: telefone, _observacoes: observacoes, _titulo: titulo, _banner: path });
      if (error) throw new Error(error.message);
      return json(data);
    } catch (error) {
      if (path) await admin.storage.from(bucket).remove([path]);
      return json({ error: error instanceof SyntaxError ? 'Dados inválidos.' : error instanceof Error ? error.message : 'Não foi possível criar o atendimento.' }, 400);
    }
  }
  if (req.method !== 'GET') return json({ error: 'Método não permitido.' }, 405);
  const url = new URL(req.url);
  const params = z.object({ id: z.string().uuid(), img: z.enum(['1']).optional(), v: z.string().max(100).optional() }).strict().safeParse(Object.fromEntries(url.searchParams));
  if (!params.success) return json({ error: 'Link inválido.' }, 400);
  // Public cover only: never select token_hash, customer fields or messages.
  const { data: cover, error } = await admin.from('atendimentos').select('id,nome_exclusivo,banner_path').eq('id', params.data.id).eq('modalidade', 'exclusivo').eq('revogado', false).maybeSingle();
  if (error || !cover) return json({ error: 'Link indisponível.' }, 404);
  const version = cover.banner_path?.split('/').pop()?.replace('.jpg', '') || '';
  const self = `${base}/functions/v1/atendimento-preview?id=${cover.id}${version ? `&v=${version}` : ''}`;
  if (params.data.img) {
    if (!cover.banner_path) return json({ error: 'Sem banner.' }, 404);
    const { data, error: downloadError } = await admin.storage.from(bucket).download(cover.banner_path);
    if (downloadError || !data) return json({ error: 'Banner indisponível.' }, 404);
    return new Response(data, { headers: { ...corsHeaders, 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
  }
  return new Response(previewHtml(cover.nome_exclusivo, self, cover.banner_path ? `${self}&img=1` : null, `${APP}/atendimento/sala`), { headers: { ...corsHeaders, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
});