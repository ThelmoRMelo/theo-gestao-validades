import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import ConversaAtendimento from '@/components/atendimentos/ConversaAtendimento';
import InstalarAtendimento from '@/components/atendimentos/InstalarAtendimento';
import { bannerAtendimento, consultarSala, enviarVisitante, iniciarAtendimento, statusAtendimento } from '@/lib/atendimentos';

export default function AtendimentoPublico() {
  const location = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const token = location.hash.slice(1);
  const sala = location.pathname.endsWith('/sala');
  const [nome, setNome] = useState('');
  const [telefone, setTelefone] = useState('');
  const [pagina, setPagina] = useState(0);
  const valida = /^[A-Za-z0-9_-]{32}$/.test(token);
  const conversa = useQuery({ queryKey: ['atendimento-publico', token, pagina], queryFn: () => consultarSala(token, pagina), enabled: sala && valida,
    // Visitantes não recebem linhas nem canais do chat interno: consulta autenticada pelo segredo.
    refetchInterval: q => q.state.error ? false : 3000, retry: false });
  const iniciar = useMutation({ mutationFn: () => iniciarAtendimento(nome, telefone), onSuccess: data => navigate(`/atendimento/sala#${data.token}`), onError: e => toast.error(e.message) });
  const enviar = useMutation({ mutationFn: (texto: string) => enviarVisitante(token, texto), onSuccess: () => { setPagina(0); qc.invalidateQueries({ queryKey: ['atendimento-publico', token] }); }, onError: e => toast.error(e.message) });

  return <main className="min-h-dvh bg-background text-foreground flex flex-col items-center p-3 sm:p-6">
    <div className="w-full max-w-3xl rounded-2xl border border-primary/20 bg-card shadow-xl flex flex-col overflow-hidden h-[calc(100dvh-1.5rem)] sm:h-[calc(100dvh-3rem)]">
      <header className="p-4 sm:p-5 border-b border-border flex gap-3 items-center bg-primary/10">
        <img src="/atendimento-192.png" alt="" className="w-12 h-12 rounded-xl shrink-0" />
        <div className="min-w-0 flex-1"><h1 className="font-display font-bold text-base sm:text-lg break-words">{conversa.data?.nome_exclusivo || 'Atendimento ThéoGestão'}</h1><p className="text-xs text-muted-foreground">{conversa.data ? `${conversa.data.cliente_nome} · ${statusAtendimento[conversa.data.status]}` : 'Um espaço para conversar com nossa equipe'}</p></div>
        <InstalarAtendimento />
      </header>
      {conversa.data?.tem_banner && <img src={bannerAtendimento(conversa.data.id, conversa.data.banner_version)} alt={`Banner de ${conversa.data.nome_exclusivo || 'Atendimento ThéoGestão'}`} className="w-full max-h-36 sm:max-h-52 object-contain bg-background shrink-0" />}
      {!sala ? <div className="flex-1 flex flex-col justify-center items-center p-6">
        <form onSubmit={e => { e.preventDefault(); iniciar.mutate(); }} className="w-full max-w-sm space-y-5">
          <div><h2 className="text-2xl font-bold mb-2">Como podemos ajudar?</h2><p className="text-sm text-muted-foreground">Informe seu nome e inicie uma conversa individual com a equipe.</p></div>
          <label className="block text-sm space-y-2"><span>Seu nome</span><Input autoComplete="name" value={nome} onChange={e => setNome(e.target.value)} required minLength={2} maxLength={80} /></label>
          <label className="block text-sm space-y-2"><span>Telefone (opcional)</span><Input type="tel" autoComplete="tel" value={telefone} onChange={e => setTelefone(e.target.value)} maxLength={25} /></label>
          <Button className="w-full" type="submit" disabled={iniciar.isPending}>{iniciar.isPending ? 'Iniciando…' : 'Iniciar atendimento'}</Button>
          <p className="text-xs text-muted-foreground flex gap-2"><ShieldCheck className="h-4 w-4 shrink-0"/>Não é necessário criar uma conta. Guarde o link da sua sala e não o compartilhe com terceiros.</p>
        </form>
      </div> : !valida ? <p role="alert" className="p-6">Link de atendimento inválido ou revogado.</p> : conversa.isError ? <div role="alert" className="p-6 space-y-4"><p>{conversa.error.message}</p><Button variant="outline" onClick={() => conversa.refetch()}>Tentar novamente</Button></div> : !conversa.data ? <p role="status" className="p-6">Carregando conversa…</p> : <ConversaAtendimento conversationId={conversa.data.id} visitante token={token} mensagens={conversa.data.mensagens} encerrado={conversa.data.status === 'encerrado'} pendente={enviar.isPending} onEnviar={texto => enviar.mutateAsync(texto)} total={conversa.data.total} pagina={pagina} onPagina={setPagina} onMediaEnviada={() => { setPagina(0); void qc.invalidateQueries({ queryKey: ['atendimento-publico', token] }); }} />}
    </div>
  </main>;
}
