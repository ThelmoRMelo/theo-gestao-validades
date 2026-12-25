import { FormEvent, useEffect, useRef, useState } from 'react';
import { Check, CheckCheck, Paperclip, Send, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MensagemAtendimento } from '@/lib/atendimentos';
import { prepararEEnviarMidia } from '@/lib/chatMediaClient';
import MediaBubbleContent from '@/components/chat/MediaBubbleContent';
import VoiceRecorder from '@/components/chat/VoiceRecorder';
import { toast } from 'sonner';
import FotoAtendente from './FotoAtendente';

interface Props {
  conversationId: string; mensagens: MensagemAtendimento[]; visitante?: boolean; token?: string; encerrado: boolean; pendente: boolean;
  onEnviar: (texto: string) => Promise<void>; pagina: number; total: number; onPagina: (pagina: number) => void;
  onMediaEnviada?: () => void;
}
export default function ConversaAtendimento({ conversationId, mensagens, visitante, token, encerrado, pendente, onEnviar, pagina, total, onPagina, onMediaEnviada }: Props) {
  const [texto, setTexto] = useState('');
  const [enviandoMidia, setEnviandoMidia] = useState(false);
  const fim = useRef<HTMLDivElement>(null);
  const seletorMidia = useRef<HTMLInputElement>(null);
  const ultimoId = mensagens[mensagens.length - 1]?.id;
  useEffect(() => { if (pagina === 0) fim.current?.scrollIntoView({ block: 'nearest' }); }, [ultimoId, pagina]);
  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!texto.trim() || pendente || encerrado) return;
    try { await onEnviar(texto); setTexto(''); } catch { /* Erro apresentado pelo chamador; preservar texto. */ }
  }
  async function enviarMidia(file: File, duracao?: number) {
    if (encerrado) throw new Error('Este atendimento está encerrado.');
    if (visitante && !token) throw new Error('O link deste atendimento não é válido.');
    if (!navigator.onLine) throw new Error('Conecte-se à internet para enviar mídia.');
    setEnviandoMidia(true);
    try {
      await prepararEEnviarMidia('atendimento', conversationId, file, {
        ...(visitante && token ? { token } : {}),
        duracao: duracao ?? null,
        legenda: texto.trim() || undefined,
      });
      setTexto('');
      onMediaEnviada?.();
      toast.success('Mídia enviada.');
    } finally {
      setEnviandoMidia(false);
    }
  }
  async function selecionarMidia(file?: File) {
    if (!file) return;
    try { await enviarMidia(file); }
    catch (error) { toast.error(error instanceof Error ? error.message : 'Não foi possível enviar a mídia.'); }
  }
  return <div className="flex flex-col min-h-0 flex-1">
    <div className="flex justify-center gap-2 p-2 border-b border-border">
      <Button variant="ghost" size="sm" disabled={(pagina + 1) * 50 >= total} onClick={() => onPagina(pagina + 1)}>Mensagens anteriores</Button>
      {pagina > 0 && <Button variant="ghost" size="sm" onClick={() => onPagina(pagina - 1)}>Mais recentes</Button>}
    </div>
    <div className="flex-1 overflow-y-auto p-4 space-y-3" aria-label="Histórico de mensagens" role="log" aria-live="polite">
      {mensagens.length === 0 && <p className="text-center text-muted-foreground text-sm py-10">Envie uma mensagem para começar a conversa.</p>}
      {mensagens.map(m => {
        const minha = m.remetente_tipo === (visitante ? 'cliente' : 'admin');
        if (m.remetente_tipo === 'sistema') return <p key={m.id} className="text-center text-xs text-muted-foreground px-3 py-2">{m.mensagem}</p>;
        return <div key={m.id} className={`flex ${minha ? 'justify-end' : 'justify-start'}`}>
          <div className={`max-w-[88%] sm:max-w-[75%] rounded-2xl p-3 min-w-0 ${minha ? 'bg-primary/20 border border-primary/30 rounded-br-sm' : 'bg-muted border border-border rounded-bl-sm'}`}>
            <div className="flex items-center gap-2 mb-1">{m.remetente_tipo === 'admin' && m.remetente_id && <FotoAtendente id={m.remetente_id} token={token} nome={m.remetente_nome} />}<p className="text-xs font-semibold text-primary">{m.remetente_nome || 'Atendente'}</p></div>
            {m.media_id && <div className="mb-2"><MediaBubbleContent mediaId={m.media_id} ambito="atendimento" token={token} /></div>}
            {m.mensagem && <p className="text-sm whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{m.mensagem}</p>}
            <div className="flex justify-end items-center gap-1 text-[10px] text-muted-foreground mt-1">
              <time dateTime={m.created_at}>{new Date(m.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</time>
              {minha && <span aria-label={m.lida ? 'Lida' : 'Enviada'} title={m.lida ? 'Lida' : 'Enviada'}>{m.lida ? <CheckCheck className="h-3.5 w-3.5 text-primary"/> : <Check className="h-3.5 w-3.5"/>}</span>}
            </div>
          </div>
        </div>;
      })}
      <div ref={fim} />
    </div>
    {encerrado ? <div className="p-4 text-center text-muted-foreground border-t border-border text-sm">Este atendimento foi encerrado. O histórico continua disponível.</div> :
      <form onSubmit={enviar} className="flex items-end gap-2 p-3 border-t border-border bg-card">
        <input ref={seletorMidia} type="file" accept="image/*,audio/mpeg,audio/mp4,audio/aac,audio/ogg,audio/webm,audio/wav,audio/x-wav,.mp3,.m4a,.aac,.ogg,.wav,video/mp4,video/webm,video/quicktime" className="hidden" onChange={event => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''; void selecionarMidia(file); }} />
        <Button type="button" size="icon" variant="outline" aria-label="Anexar foto, áudio ou vídeo" title="Anexar foto, áudio ou vídeo" disabled={pendente || enviandoMidia || encerrado} onClick={() => seletorMidia.current?.click()}><Paperclip className="h-4 w-4" /></Button>
        <VoiceRecorder disabled={pendente || enviandoMidia || encerrado} onUpload={enviarMidia} />
        <textarea aria-label="Mensagem" value={texto} onChange={e => setTexto(e.target.value)} maxLength={2000} rows={2} placeholder="Digite sua mensagem…" className="flex-1 min-w-0 resize-none rounded-xl bg-background border border-input p-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary" />
        <Button type="submit" size="icon" aria-label="Enviar mensagem" disabled={pendente || enviandoMidia || !texto.trim()}><Send className="h-4 w-4" /></Button>
      </form>}
    {pendente && <p role="status" className="text-xs text-center text-muted-foreground">Enviando…</p>}
    {enviandoMidia && <p role="status" className="text-xs text-center text-muted-foreground">Enviando mídia…</p>}
    <p className="text-[10px] text-muted-foreground flex justify-center gap-1 py-2"><ShieldCheck className="h-3 w-3" /> Conversa de acesso restrito</p>
  </div>;
}
