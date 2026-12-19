import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

declare global {
  interface Window {
    atendimentoPwa?: { configure(path: string): void; available(): boolean; install(): Promise<boolean> };
  }
}

export function IdentidadeAtendimento() {
  const { pathname } = useLocation();
  useEffect(() => { window.atendimentoPwa?.configure(pathname); }, [pathname]);
  return null;
}

export default function InstalarAtendimento() {
  const [guia, setGuia] = useState(false);
  const [instalando, setInstalando] = useState(false);
  const [instalado, setInstalado] = useState(false);
  useEffect(() => {
    const media = window.matchMedia('(display-mode: standalone)');
    const atualizar = () => setInstalado(media.matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
    const concluir = () => setInstalado(true);
    atualizar();
    media.addEventListener('change', atualizar);
    window.addEventListener('appinstalled', concluir);
    return () => { media.removeEventListener('change', atualizar); window.removeEventListener('appinstalled', concluir); };
  }, []);
  const instalar = async () => {
    if (!window.atendimentoPwa?.available()) { setGuia(true); return; }
    setInstalando(true);
    try { await window.atendimentoPwa.install(); } catch { setGuia(true); }
    finally { setInstalando(false); }
  };
  if (instalado) return null;
  return <>
    <Button variant="outline" size="sm" className="shrink-0" onClick={instalar} disabled={instalando} aria-label="Instalar atendimento">
      <Download /><span className="hidden sm:inline">Instalar</span>
    </Button>
    <Dialog open={guia} onOpenChange={setGuia}>
      <DialogContent className="w-[calc(100%_-_2rem)] rounded-2xl max-w-sm max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <img src="/atendimento-192.png" alt="" className="w-16 h-16 rounded-2xl mb-2 mx-auto sm:mx-0" />
          <DialogTitle>Atendimento ThéoGestão no celular</DialogTitle>
          <DialogDescription>Um atalho só para o atendimento, sem menus de gestão.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <p><strong>No iPhone:</strong> abra no Safari, toque em Compartilhar e escolha Adicionar à Tela de Início.</p>
          <p><strong>No Android:</strong> abra no Chrome e procure Instalar aplicativo ou Adicionar à tela inicial no menu ⋮.</p>
          <p><strong>No computador:</strong> procure a opção de instalação na barra de endereço ou no menu do navegador.</p>
          <p className="text-muted-foreground">Se abriu pelo WhatsApp, use a opção de abrir no navegador. A disponibilidade depende do navegador.</p>
          <p className="text-muted-foreground">O ícone abre a recepção do atendimento. Para continuar uma conversa existente, guarde e abra o link exclusivo da sua sala. É necessária conexão com a internet.</p>
        </div>
      </DialogContent>
    </Dialog>
  </>;
}