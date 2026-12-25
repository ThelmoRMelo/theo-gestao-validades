import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2, Mic2, Pause, Play, RefreshCw, ZoomIn, ZoomOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { obterUrlMidia } from '@/lib/chatMediaClient';
import type { ChatMediaAccess, MediaScope } from '@/lib/chatMediaClient';

interface Props { mediaId: string; ambito: MediaScope; token?: string }

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds)) return '0:00';
  return `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`;
}

export default function MediaBubbleContent({ mediaId, ambito, token }: Props) {
  const [media, setMedia] = useState<ChatMediaAccess | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [lightbox, setLightbox] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement>(null);
  const retriedRef = useRef(false);

  const load = useCallback(async (refresh = false) => {
    setLoading(true);
    setError(false);
    try {
      setMedia(await obterUrlMidia(ambito, mediaId, token, refresh));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [ambito, mediaId, token]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { retriedRef.current = false; }, [mediaId]);

  function retryExpiredUrl() {
    if (retriedRef.current) {
      setError(true);
      return;
    }
    retriedRef.current = true;
    void load(true);
  }

  async function toggleAudio() {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      try { await audio.play(); setPlaying(true); } catch { retryExpiredUrl(); }
    } else {
      audio.pause();
      setPlaying(false);
    }
  }

  if (loading) return <div className="flex h-24 w-48 items-center justify-center rounded-xl border border-border bg-card/70" role="status" aria-label="Carregando mídia"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>;
  if (error || !media) return <div className="flex max-w-64 items-center gap-2 rounded-xl border border-border bg-card p-3 text-sm text-muted-foreground"><AlertCircle className="h-4 w-4 shrink-0" /><span>Não foi possível carregar a mídia.</span><Button size="icon" variant="ghost" aria-label="Tentar carregar mídia novamente" onClick={() => { retriedRef.current = false; void load(true); }}><RefreshCw className="h-4 w-4" /></Button></div>;

  if (media.tipo === 'image') return <>
    <button type="button" onClick={() => setLightbox(true)} className="block max-w-full overflow-hidden rounded-xl border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label={`Ampliar imagem ${media.nome}`}>
      <img src={media.url} alt={media.nome} onError={retryExpiredUrl} className="max-h-80 max-w-full cursor-zoom-in object-contain" />
    </button>
    <Dialog open={lightbox} onOpenChange={setLightbox}>
      <DialogContent className="max-w-[95vw] border-border bg-background p-3 sm:max-w-5xl">
        <DialogTitle className="sr-only">Visualizar imagem: {media.nome}</DialogTitle>
        <div className="flex justify-end gap-2 pr-10">
          <Button size="icon" variant="outline" aria-label={zoomed ? 'Reduzir imagem' : 'Ampliar imagem'} onClick={() => setZoomed(value => !value)}>{zoomed ? <ZoomOut /> : <ZoomIn />}</Button>
        </div>
        <div className="max-h-[80vh] overflow-auto text-center"><img src={media.url} alt={media.nome} onError={retryExpiredUrl} className={`mx-auto max-h-[78vh] object-contain transition-transform ${zoomed ? 'scale-150 cursor-zoom-out' : 'cursor-zoom-in'}`} onClick={() => setZoomed(value => !value)} /></div>
      </DialogContent>
    </Dialog>
  </>;

  if (media.tipo === 'audio') return <div className="flex min-w-52 max-w-72 items-center gap-2 rounded-xl border border-border bg-card p-2">
    <audio ref={audioRef} src={media.url} preload="metadata" className="hidden" onLoadedMetadata={event => setDuration(event.currentTarget.duration)} onTimeUpdate={event => setCurrentTime(event.currentTarget.currentTime)} onEnded={() => setPlaying(false)} onError={retryExpiredUrl} />
    <Button size="icon" variant="outline" aria-label={playing ? 'Pausar áudio' : 'Reproduzir áudio'} onClick={() => void toggleAudio()}>{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</Button>
    <Mic2 className="h-4 w-4 shrink-0 text-primary" />
    <div className="min-w-0 flex-1">
      <input type="range" min={0} max={duration || media.duracao || 1} step="0.1" value={Math.min(currentTime, duration || media.duracao || 1)} aria-label="Progresso do áudio" onChange={event => { if (audioRef.current) audioRef.current.currentTime = Number(event.target.value); }} className="h-1 w-full cursor-pointer accent-primary" />
      <div className="flex justify-between text-[10px] text-muted-foreground"><span>{formatTime(currentTime)}</span><span>{formatTime(duration || media.duracao || 0)}</span></div>
    </div>
  </div>;

  return <video src={media.url} controls preload="metadata" playsInline onError={retryExpiredUrl} className="max-h-96 max-w-full rounded-xl border border-border bg-card" aria-label={media.nome} />;
}
