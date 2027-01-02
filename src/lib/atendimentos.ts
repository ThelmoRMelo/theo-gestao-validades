import { supabase } from '@/integrations/supabase/client';
import { capaBase64, linkCapa } from './atendimentoCapa';

export interface Atendimento {
  nome_exclusivo?: string | null; tem_banner?: boolean; banner_version?: string;
  id: string; cliente_nome: string; cliente_telefone: string; observacoes: string;
  modalidade: 'exclusivo' | 'publico'; status: 'novo' | 'em_andamento' | 'aguardando' | 'encerrado';
  revogado: boolean; nao_lidas: number; ultima_mensagem: string; ultima_atividade: string; created_at: string;
}
export interface MensagemAtendimento {
  id: string; remetente_id?: string; remetente_tipo: 'cliente' | 'admin' | 'sistema'; remetente_nome: string;
  mensagem: string; media_id?: string | null; lida: boolean; created_at: string;
}
export interface HistoricoAtendimento { total: number; mensagens: MensagemAtendimento[] }
export interface SalaAtendimento extends HistoricoAtendimento {
  nome_exclusivo?: string | null; tem_banner?: boolean; banner_version?: string;
  id: string; cliente_nome: string; status: Atendimento['status']; modalidade: Atendimento['modalidade'];
}
export const statusAtendimento: Record<Atendimento['status'], string> = {
  novo: 'Novo', em_andamento: 'Em andamento', aguardando: 'Aguardando resposta', encerrado: 'Encerrado',
};
export function linkAtendimento(token?: string) {
  // Fragmentos não são enviados ao servidor nem ao cabeçalho Referer.
  return `${window.location.origin}/atendimento${token ? `/sala#${token}` : ''}`;
}
export const linkCompartilharAtendimento = (id: string, token: string, version = '') => linkCapa(import.meta.env.VITE_SUPABASE_URL, id, token, version);
export function bannerAtendimento(id: string, version = '') {
  const url = new URL(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/atendimento-preview`);
  url.searchParams.set('id', id); url.searchParams.set('img', '1'); if (version) url.searchParams.set('v', version);
  return url.toString();
}
export async function iniciarAtendimento(nome: string, telefone: string) {
  const { data, error } = await supabase.rpc('atd_iniciar_publico', { _nome: nome, _telefone: telefone });
  if (error) throw error;
  return data as unknown as { token: string };
}
export async function consultarSala(token: string, pagina: number) {
  const { data, error } = await supabase.rpc('atd_consultar_sala', { _token: token, _pagina: pagina });
  if (error) throw error;
  return data as unknown as SalaAtendimento;
}
export async function enviarVisitante(token: string, mensagem: string) {
  const { error } = await supabase.rpc('atd_enviar_cliente', { _token: token, _mensagem: mensagem });
  if (error) throw error;
}
export async function buscarAtendimentos(operador: string, busca: string, status: string, modalidade: string, pagina: number) {
  const { data, error } = await supabase.rpc('atd_buscar', { _operador: operador, _busca: busca, _status: status, _modalidade: modalidade, _pagina: pagina });
  if (error) throw error;
  return data as unknown as { itens: Atendimento[]; total: number };
}
export async function historicoAtendimento(operador: string, id: string, pagina: number) {
  const { data, error } = await supabase.rpc('atd_historico', { _operador: operador, _id: id, _pagina: pagina });
  if (error) throw error;
  return data as unknown as HistoricoAtendimento;
}
export async function enviarAtendente(operador: string, id: string, mensagem: string) {
  const { error } = await supabase.rpc('atd_enviar_admin', { _operador: operador, _id: id, _mensagem: mensagem });
  if (error) throw error;
}
export async function criarExclusivo(_operador: string, nome: string, telefone: string, observacoes: string, titulo = '', banner: Blob | null = null) {
  const { data, error } = await supabase.functions.invoke('atendimento-preview', { body: { nome, telefone, observacoes, titulo, banner: banner ? await capaBase64(banner) : null } });
  if (error) {
    let message = 'Não foi possível criar o atendimento. Tente novamente.';
    try { const details = await error.context?.json(); if (details?.error) message = details.error; } catch { /* retain readable fallback */ }
    throw new Error(message);
  }
  return data as { id: string; token: string; nome_exclusivo?: string; banner_version?: string };
}
export async function alterarAtendimento(operador: string, id: string, acao: string) {
  const { error } = await supabase.rpc('atd_alterar', { _operador: operador, _id: id, _acao: acao });
  if (error) throw error;
}
export async function regerarLink(operador: string, id: string) {
  const { data, error } = await supabase.rpc('atd_regerar_link', { _operador: operador, _id: id });
  if (error) throw error;
  return data as unknown as { token: string };
}
