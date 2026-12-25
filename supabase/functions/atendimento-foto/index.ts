import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const schema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{32}$/), remetente: z.string().uuid() });
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const headers = { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'Método inválido.' }), { status: 405, headers });
  try {
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return new Response(JSON.stringify({ error: 'Dados inválidos.' }), { status: 400, headers });
    const url = Deno.env.get('SUPABASE_URL')!;
    const visitor = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!);
    // O token autoriza apenas a foto de um remetente que participou da própria conversa.
    const { data: path, error } = await visitor.rpc('atd_foto_path', { _token: parsed.data.token, _remetente: parsed.data.remetente });
    if (error) return new Response(JSON.stringify({ error: 'Foto indisponível.' }), { status: 403, headers });
    if (!path) return new Response(JSON.stringify({ url: null }), { headers });
    const storage = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const signed = await storage.storage.from('atendimento-perfis').createSignedUrl(path, 60);
    if (signed.error) return new Response(JSON.stringify({ error: 'Foto indisponível.' }), { status: 404, headers });
    return new Response(JSON.stringify({ url: signed.data.signedUrl }), { headers });
  } catch {
    return new Response(JSON.stringify({ error: 'Não foi possível consultar a foto.' }), { status: 400, headers });
  }
});
