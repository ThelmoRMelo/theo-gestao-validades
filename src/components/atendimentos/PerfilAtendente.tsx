import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';

export default function PerfilAtendente({ operador }: { operador: string }) {
  const qc = useQueryClient();
  const [nome, setNome] = useState<string | undefined>();
  const [arquivo, setArquivo] = useState<File | null>(null);
  const perfil = useQuery({ queryKey: ['atendente-perfil', operador], queryFn: async () => {
    const { data, error } = await supabase.from('profiles').select('nome, foto_path').eq('id', operador).maybeSingle();
    if (error) throw error;
    let foto: string | undefined;
    if (data?.foto_path) {
      const signed = await supabase.storage.from('atendimento-perfis').createSignedUrl(data.foto_path, 60);
      foto = signed.data?.signedUrl;
    }
    return { ...data, foto };
  }, refetchInterval: 45000 });
  const salvar = useMutation({ mutationFn: async () => {
    let path = perfil.data?.foto_path || null;
    let uploaded: string | null = null;
    if (arquivo) {
      if (!['image/jpeg','image/png','image/webp'].includes(arquivo.type) || arquivo.size > 1024 * 1024) throw new Error('Escolha uma foto JPEG, PNG ou WebP de até 1 MB.');
      const extensao = arquivo.type === 'image/png' ? 'png' : arquivo.type === 'image/webp' ? 'webp' : 'jpg';
      path = `${operador}/${crypto.randomUUID()}.${extensao}`;
      const { error } = await supabase.storage.from('atendimento-perfis').upload(path, arquivo, { contentType: arquivo.type });
      if (error) throw error;
      uploaded = path;
    }
    const { error } = await supabase.rpc('atd_salvar_perfil', { _nome: nome ?? perfil.data?.nome ?? '', _foto_path: path });
    if (error) { if (uploaded) await supabase.storage.from('atendimento-perfis').remove([uploaded]); throw error; }
    // A foto anterior pode ter um link assinado válido por mais alguns segundos.
    if (uploaded && perfil.data?.foto_path) await supabase.storage.from('atendimento-perfis').remove([perfil.data.foto_path]);
  }, onSuccess: () => { setArquivo(null); qc.invalidateQueries({ queryKey: ['atendente-perfil', operador] }); toast.success('Perfil salvo.'); }, onError: e => toast.error(e.message) });
  return <details className="glass-card p-4"><summary className="cursor-pointer text-sm font-medium">Meu nome e foto</summary>
    {perfil.isError ? <p role="alert">Não foi possível carregar seu perfil.</p> : <form className="flex flex-wrap gap-3 items-end mt-4" onSubmit={e => { e.preventDefault(); salvar.mutate(); }}>
      {perfil.data?.foto && <img src={perfil.data.foto} alt="Minha foto" className="w-12 h-12 object-cover rounded-full"/>}
      <label className="text-sm space-y-2 flex-1 min-w-[180px]"><span>Nome do atendente</span><Input required minLength={2} maxLength={80} value={nome ?? perfil.data?.nome ?? ''} onChange={e => setNome(e.target.value)}/></label>
      <label className="text-sm space-y-2 flex-1 min-w-[180px]"><span>Foto do atendente (até 1 MB)</span><Input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => setArquivo(e.target.files?.[0] || null)}/></label>
      <Button disabled={salvar.isPending || perfil.isLoading}>{salvar.isPending ? 'Salvando…' : 'Salvar perfil'}</Button>
    </form>}
  </details>;
}
