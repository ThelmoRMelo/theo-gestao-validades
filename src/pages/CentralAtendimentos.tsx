import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, MessageCircle, Plus, Search, ArrowLeft, LogOut } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import ConversaAtendimento from '@/components/atendimentos/ConversaAtendimento';
import PerfilAtendente from '@/components/atendimentos/PerfilAtendente';
import { alterarAtendimento, buscarAtendimentos, criarExclusivo, enviarAtendente, historicoAtendimento, linkAtendimento, regerarLink, statusAtendimento } from '@/lib/atendimentos';

export default function CentralAtendimentos() {
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const busca = params.get('busca') || '';
  const status = params.get('status') || '';
  const modalidade = params.get('modalidade') || '';
  const pagina = Math.max(0, Number(params.get('pagina')) || 0);
  const selecionado = params.get('sala') || '';
  const [sessao, setSessao] = useState<string | null>(null);
  const [verificando, setVerificando] = useState(true);
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [novo, setNovo] = useState(false);
  const [nome, setNome] = useState('');
  const [telefone, setTelefone] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [historicoPagina, setHistoricoPagina] = useState(0);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [linkGerado, setLinkGerado] = useState('');
  function filtro(key: string, value: string) {
    setParams(prev => { const next = new URLSearchParams(prev); value ? next.set(key, value) : next.delete(key); if (key !== 'pagina' && key !== 'sala') next.delete('pagina'); return next; });
  }
  useEffect(() => {
    let ativo = true;
    async function verificar() {
      const { data } = await supabase.auth.getUser();
      if (ativo) { setSessao(data.user?.id || null); setVerificando(false); }
    }
    const { data } = supabase.auth.onAuthStateChange(() => { window.setTimeout(verificar, 0); });
    verificar();
    return () => { ativo = false; data.subscription.unsubscribe(); };
  }, []);
  const autorizado = useQuery({ queryKey: ['atendimento-autorizado', sessao], enabled: !!sessao, queryFn: async () => {
    const { data, error } = await supabase.from('atendimento_operadores').select('ativo').eq('user_id', sessao!).maybeSingle();
    if (error) throw error;
    return !!data?.ativo;
  }, retry: false });
  const operador = sessao || '';
  const lista = useQuery({ queryKey: ['atendimentos-lista', operador, busca, status, modalidade, pagina], enabled: autorizado.data === true,
    queryFn: () => buscarAtendimentos(operador, busca, status, modalidade, pagina), refetchInterval: 15000 });
  const atual = lista.data?.itens.find(a => a.id === selecionado);
  const historico = useQuery({ queryKey: ['atendimento-historico', operador, selecionado, historicoPagina], enabled: autorizado.data === true && !!atual,
    queryFn: () => historicoAtendimento(operador, selecionado, historicoPagina), refetchInterval: 5000 });
  useEffect(() => { setHistoricoPagina(0); }, [selecionado]);
  useEffect(() => {
    if (!autorizado.data) return;
    const channel = supabase.channel('atendimentos-admin', { config: { private: true } });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const atualizar = () => { if (!timer) timer = setTimeout(() => { timer = undefined; qc.invalidateQueries({ queryKey: ['atendimentos-lista'] }); qc.invalidateQueries({ queryKey: ['atendimento-historico'] }); }, 250); };
    channel.on('broadcast', { event: 'mudou' }, atualizar).subscribe(s => { if (s === 'SUBSCRIBED') atualizar(); });
    return () => { clearTimeout(timer); supabase.removeChannel(channel); };
  }, [autorizado.data, qc]);
  const login = useMutation({ mutationFn: async () => {
    const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
    if (error) throw error;
  }, onSuccess: () => setSenha(''), onError: () => toast.error('Não foi possível entrar. Confira o e-mail e a senha da conta.') });
  const invalidar = () => { qc.invalidateQueries({ queryKey: ['atendimentos-lista'] }); qc.invalidateQueries({ queryKey: ['atendimento-historico'] }); };
  const criar = useMutation({ mutationFn: () => criarExclusivo(operador, nome, telefone, observacoes), onSuccess: data => {
    const link = linkAtendimento(data.token); setLinks(prev => ({ ...prev, [data.id]: link })); setLinkGerado(link); setNovo(false); setNome(''); setTelefone(''); setObservacoes(''); filtro('sala', data.id); invalidar();
  }, onError: e => toast.error(e.message) });
  const enviar = useMutation({ mutationFn: (texto: string) => enviarAtendente(operador, selecionado, texto), onSuccess: () => { setHistoricoPagina(0); invalidar(); }, onError: e => toast.error(e.message) });
  const acao = useMutation({ mutationFn: (tipo: string) => alterarAtendimento(operador, selecionado, tipo), onSuccess: () => { invalidar(); toast.success('Atendimento atualizado.'); }, onError: e => toast.error(e.message) });
  const regenerar = useMutation({ mutationFn: () => regerarLink(operador, selecionado), onSuccess: data => {
    const link = linkAtendimento(data.token); setLinks(prev => ({ ...prev, [selecionado]: link })); setLinkGerado(link); invalidar();
  }, onError: e => toast.error(e.message) });
  async function copiar(link: string) { try { await navigator.clipboard.writeText(link); toast.success('Link copiado!'); } catch { setLinkGerado(link); toast.error('Selecione e copie o link abaixo.'); } }
  async function sair() { await supabase.auth.signOut(); qc.removeQueries({ queryKey: ['atendimentos-lista'] }); qc.removeQueries({ queryKey: ['atendimento-historico'] }); setLinks({}); }
  function confirmar(tipo: string) {
    const texto = tipo === 'revogar' ? 'Revogar o acesso do cliente? O histórico será preservado.' : tipo === 'encerrar' ? 'Encerrar este atendimento? O cliente não poderá enviar novas mensagens.' : 'Reabrir este atendimento?';
    if (window.confirm(texto)) acao.mutate(tipo);
  }
  const seletor = 'rounded-lg border border-input bg-background text-sm px-3 h-10 min-w-0';
  return <main className="min-h-dvh bg-background text-foreground p-3 sm:p-6">
    <div className="max-w-7xl mx-auto space-y-4">
      <header className="flex items-center gap-3 flex-wrap">
        <Button asChild variant="outline" size="icon"><Link to="/chat" aria-label="Voltar ao Chat"><ArrowLeft /></Link></Button>
        <div className="flex-1"><h1 className="font-display text-xl sm:text-2xl font-bold text-primary">Central de Atendimentos</h1><p className="text-xs text-muted-foreground">Conversas externas, organizadas e de acesso restrito</p></div>
        {sessao && <Button variant="ghost" onClick={sair}><LogOut /> Sair da central</Button>}
      </header>
      {verificando ? <p role="status">Verificando acesso…</p> : !sessao ? <div className="glass-card p-6 max-w-md mx-auto mt-10">
        <h2 className="text-lg font-semibold mb-2">Acesso da equipe</h2><p className="text-sm text-muted-foreground mb-5">Entre com a conta autorizada para a Central. A identificação do Chat interno não concede acesso aos atendimentos externos.</p>
        <form onSubmit={e => { e.preventDefault(); login.mutate(); }} className="space-y-4">
          <label className="block text-sm space-y-2"><span>E-mail</span><Input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} /></label>
          <label className="block text-sm space-y-2"><span>Senha</span><Input type="password" autoComplete="current-password" required value={senha} onChange={e => setSenha(e.target.value)} /></label>
          <Button className="w-full" disabled={login.isPending}>{login.isPending ? 'Entrando…' : 'Entrar na central'}</Button>
        </form>
      </div> : autorizado.isLoading ? <p role="status">Verificando autorização…</p> : autorizado.isError ? <p role="alert">Não foi possível verificar sua autorização. <Button variant="link" onClick={() => autorizado.refetch()}>Tentar novamente</Button></p> : !autorizado.data ? <div role="alert" className="glass-card p-6">Esta conta ainda não está autorizada a administrar a Central. O responsável pelo projeto precisa liberar o acesso.</div> : <>
        <PerfilAtendente operador={operador} />
        <section className="glass-card p-4 flex gap-2 flex-wrap items-center">
          <Button onClick={() => setNovo(true)}><Plus/> Atendimento exclusivo</Button>
          <Button variant="outline" onClick={() => copiar(linkAtendimento())}><Copy/> Copiar link público</Button>
          <Button variant="outline" asChild><a href={`https://wa.me/?text=${encodeURIComponent('Converse com nossa equipe: ' + linkAtendimento())}`} target="_blank" rel="noopener noreferrer">Compartilhar no WhatsApp</a></Button>
        </section>
        <div className="grid md:grid-cols-[minmax(260px,340px)_minmax(0,1fr)] gap-4">
          <section className={`glass-card p-3 space-y-3 min-w-0 ${atual ? 'hidden md:block' : ''}`}>
            <label className="flex items-center gap-2"><Search className="h-4 w-4 text-muted-foreground shrink-0"/><Input aria-label="Pesquisar por nome ou telefone" placeholder="Nome ou telefone" value={busca} onChange={e => filtro('busca', e.target.value)} /></label>
            <div className="grid grid-cols-2 gap-2">
              <select aria-label="Filtrar status" className={seletor} value={status} onChange={e => filtro('status', e.target.value)}><option value="">Todos os status</option>{Object.entries(statusAtendimento).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select>
              <select aria-label="Filtrar modalidade" className={seletor} value={modalidade} onChange={e => filtro('modalidade', e.target.value)}><option value="">Todas as modalidades</option><option value="exclusivo">Exclusivo</option><option value="publico">Público</option></select>
            </div>
            {lista.isError ? <p role="alert">{lista.error.message}</p> : lista.isLoading ? <p role="status">Carregando atendimentos…</p> : <>
              <div className="space-y-2 md:max-h-[65vh] overflow-y-auto">
                {lista.data?.itens.map(a => <button key={a.id} onClick={() => filtro('sala', a.id)} className={`w-full text-left p-3 rounded-xl border ${selecionado === a.id ? 'border-primary bg-primary/10' : 'border-border bg-background/50'}`}>
                  <div className="flex gap-2 justify-between"><strong className="truncate">{a.cliente_nome}</strong>{a.nao_lidas > 0 && <span className="rounded-full bg-primary text-primary-foreground text-xs px-2 py-1">{a.nao_lidas} novas</span>}</div>
                  <p className="text-xs text-muted-foreground">{a.cliente_telefone || 'Sem telefone'} · {a.modalidade === 'publico' ? 'Público' : 'Exclusivo'}</p>
                  <p className="text-sm truncate mt-1">{a.ultima_mensagem || 'Sem mensagens'}</p><p className="text-xs text-primary mt-2">{statusAtendimento[a.status]}{a.revogado ? ' · Link revogado' : ''}</p>
                  <p className="text-[10px] text-muted-foreground mt-1">Abertura: {new Date(a.created_at).toLocaleString('pt-BR')}</p>
                </button>)}
                {!lista.data?.itens.length && <p className="text-sm text-muted-foreground p-4">Nenhum atendimento encontrado.</p>}
              </div>
              <div className="flex justify-between items-center text-xs"><Button size="sm" variant="ghost" disabled={pagina === 0} onClick={() => filtro('pagina', String(pagina - 1))}>Anterior</Button><span>{lista.data?.total || 0} atendimentos</span><Button size="sm" variant="ghost" disabled={(pagina + 1)*30 >= (lista.data?.total || 0)} onClick={() => filtro('pagina', String(pagina + 1))}>Próxima</Button></div>
            </>}
          </section>
          <section className="glass-card min-w-0 flex flex-col h-[78dvh] md:h-[75vh] overflow-hidden">
            {!atual ? <div className="flex-1 flex items-center justify-center flex-col text-muted-foreground p-6 text-center"><MessageCircle className="w-12 h-12 text-primary/50 mb-3"/><p>Selecione um atendimento para conversar.</p></div> : <>
              <header className="p-3 border-b border-border space-y-2">
                <div className="flex gap-2 items-center"><Button variant="ghost" size="icon" className="md:hidden" aria-label="Voltar aos atendimentos" onClick={() => filtro('sala','')}><ArrowLeft/></Button><div><h2 className="font-semibold">{atual.cliente_nome}</h2><p className="text-xs text-muted-foreground">{statusAtendimento[atual.status]}{atual.revogado ? ' · Link revogado' : ''}</p></div></div>
                {atual.observacoes && <p className="text-xs text-muted-foreground break-words">Observação interna: {atual.observacoes}</p>}
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" disabled={acao.isPending} onClick={() => confirmar(atual.status === 'encerrado' ? 'reabrir' : 'encerrar')}>{atual.status === 'encerrado' ? 'Reabrir' : 'Encerrar'}</Button>
                  <Button size="sm" variant="outline" disabled={acao.isPending || atual.revogado} onClick={() => confirmar('revogar')}>Revogar link</Button>
                  {links[atual.id] && !atual.revogado && <Button size="sm" variant="outline" onClick={() => copiar(links[atual.id])}>Copiar link exclusivo</Button>}
                  <Button size="sm" variant="ghost" disabled={regenerar.isPending} onClick={() => { if (window.confirm('Gerar novo link? O link anterior deixará de funcionar.')) regenerar.mutate(); }}>Gerar novo link</Button>
                </div>
              </header>
              {historico.isError ? <p role="alert" className="p-4">{historico.error.message}</p> : !historico.data ? <p role="status" className="p-4">Carregando histórico…</p> : <ConversaAtendimento conversationId={atual.id} mensagens={historico.data.mensagens} encerrado={atual.status === 'encerrado'} pendente={enviar.isPending} onEnviar={texto => enviar.mutateAsync(texto)} total={historico.data.total} pagina={historicoPagina} onPagina={setHistoricoPagina} onMediaEnviada={() => { setHistoricoPagina(0); invalidar(); }} />}
            </>}
          </section>
        </div>
      </>}
      {novo && <div role="dialog" aria-modal="true" aria-labelledby="novo-atendimento-titulo" className="fixed inset-0 z-50 bg-background/90 flex items-center justify-center p-4">
        <form onSubmit={e => { e.preventDefault(); criar.mutate(); }} className="glass-card p-6 space-y-4 w-full max-w-md">
          <h2 id="novo-atendimento-titulo" className="font-semibold text-lg">Novo atendimento exclusivo</h2>
          <label className="block text-sm space-y-2"><span>Nome do cliente</span><Input required minLength={2} maxLength={80} value={nome} onChange={e => setNome(e.target.value)}/></label>
          <label className="block text-sm space-y-2"><span>Telefone (opcional)</span><Input type="tel" maxLength={25} value={telefone} onChange={e => setTelefone(e.target.value)}/></label>
          <label className="block text-sm space-y-2"><span>Observação interna</span><Input maxLength={500} value={observacoes} onChange={e => setObservacoes(e.target.value)}/></label>
          <div className="flex gap-2"><Button type="button" variant="outline" onClick={() => setNovo(false)}>Cancelar</Button><Button disabled={criar.isPending}>{criar.isPending ? 'Criando…' : 'Gerar link exclusivo'}</Button></div>
        </form>
      </div>}
      {linkGerado && <div role="dialog" aria-modal="true" aria-labelledby="link-atendimento-titulo" className="fixed inset-0 z-50 bg-background/90 flex items-center justify-center p-4">
        <div className="glass-card p-6 space-y-4 w-full max-w-md"><h2 id="link-atendimento-titulo" className="font-semibold">Link de atendimento</h2><p className="text-sm text-muted-foreground">Guarde este link com segurança. Depois de sair da Central, só será possível gerar um novo link, invalidando o anterior.</p><Input aria-label="Link gerado" value={linkGerado} readOnly onFocus={e => e.target.select()} /><div className="flex gap-2 flex-wrap"><Button onClick={() => copiar(linkGerado)}>Copiar link</Button><Button variant="outline" asChild><a href={`https://wa.me/?text=${encodeURIComponent('Seu atendimento: ' + linkGerado)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a></Button><Button variant="ghost" onClick={() => setLinkGerado('')}>Fechar</Button></div></div>
      </div>}
    </div>
  </main>;
}
