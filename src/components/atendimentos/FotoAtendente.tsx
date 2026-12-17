import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export default function FotoAtendente({ id, token, nome }: { id: string; token?: string; nome: string }) {
  const foto = useQuery({ queryKey: ['foto-atendente', id, token], queryFn: async () => {
    if (token) {
      const { data, error } = await supabase.functions.invoke('atendimento-foto', { body: { token, remetente: id } });
      if (error) return null;
      return data?.url as string | null;
    }
    // No painel só a foto do próprio operador é diretamente legível.
    const { data } = await supabase.from('profiles').select('foto_path').eq('id', id).maybeSingle();
    if (!data?.foto_path) return null;
    const signed = await supabase.storage.from('atendimento-perfis').createSignedUrl(data.foto_path, 60);
    return signed.data?.signedUrl || null;
  }, refetchInterval: 45000, retry: false });
  return foto.data ? <img src={foto.data} alt={`Foto de ${nome}`} className="w-7 h-7 object-cover rounded-full shrink-0"/> : <span aria-hidden="true" className="w-7 h-7 rounded-full bg-primary/15 flex items-center justify-center text-xs shrink-0">{nome.slice(0,1).toUpperCase()}</span>;
}
