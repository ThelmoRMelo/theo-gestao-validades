import { useEffect, useRef, useState } from 'react';
import { Mic, Send, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

interface Props {
  disabled?: boolean;
  onUpload: (file: File, duration: number) => Promise<void>;
}

const RECORDING_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/ogg'];

function formatDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, '0');
  return `${minutes}:${(seconds % 60).toString().padStart(2, '0')}`;
}

export default function VoiceRecorder({ disabled, onUpload }: Props) {
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<BlobPart[]>([]);
  const startedAt = useRef(0);
  const cancelOnStop = useRef(false);
  const [recording, setRecording] = useState(false);
  const [sending, setSending] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - startedAt.current) / 1000)), 250);
    return () => window.clearInterval(timer);
  }, [recording]);

  useEffect(() => () => {
    cancelOnStop.current = true;
    if (recorder.current && recorder.current.state !== 'inactive') recorder.current.stop();
    stream.current?.getTracks().forEach(track => track.stop());
  }, []);

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      toast.error('Este navegador não oferece gravação de áudio.');
      return;
    }
    let mediaStream: MediaStream | null = null;
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = mediaStream;
      const mimeType = RECORDING_TYPES.find(type => MediaRecorder.isTypeSupported(type));
      const nextRecorder = mimeType ? new MediaRecorder(mediaStream, { mimeType }) : new MediaRecorder(mediaStream);
      recorder.current = nextRecorder;
      chunks.current = [];
      cancelOnStop.current = false;
      startedAt.current = Date.now();
      setElapsed(0);
      nextRecorder.ondataavailable = event => { if (event.data.size) chunks.current.push(event.data); };
      nextRecorder.onstop = async () => {
        mediaStream.getTracks().forEach(track => track.stop());
        stream.current = null;
        setRecording(false);
        if (cancelOnStop.current) return;
        const duration = Math.max(1, Math.round((Date.now() - startedAt.current) / 1000));
        const type = nextRecorder.mimeType || 'audio/webm';
        const blob = new Blob(chunks.current, { type });
        if (chunks.current.length === 0 || blob.size === 0) {
          toast.error('A gravação ficou vazia. Tente gravar novamente.');
          return;
        }
        const extension = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
        const file = new File([blob], `gravacao_${Date.now()}.${extension}`, { type });
        setSending(true);
        try {
          await onUpload(file, duration);
        } catch (error) {
          toast.error(error instanceof Error ? error.message : 'Não foi possível enviar o áudio.');
        } finally {
          setSending(false);
        }
      };
      nextRecorder.start(250);
      setRecording(true);
    } catch {
      mediaStream?.getTracks().forEach(track => track.stop());
      stream.current = null;
      toast.error('Permita o acesso ao microfone para gravar uma mensagem de voz.');
    }
  }

  function stop(cancel: boolean) {
    cancelOnStop.current = cancel;
    if (recorder.current && recorder.current.state !== 'inactive') recorder.current.stop();
    else setRecording(false);
  }

  if (!recording) {
    return <Button type="button" size="icon" variant="outline" aria-label="Gravar mensagem de voz" title="Gravar mensagem de voz" disabled={disabled || sending} onClick={start}>
      {sending ? <span className="text-xs">…</span> : <Mic className="h-4 w-4" />}
    </Button>;
  }

  return <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-2 py-1" role="status" aria-label={`Gravando áudio, ${formatDuration(elapsed)}`}>
    <span className="h-2.5 w-2.5 rounded-full bg-destructive animate-pulse" />
    <div className="flex items-center gap-0.5 h-6" aria-hidden="true">
      {[3, 5, 2, 6, 4].map((height, index) => <span key={index} className="w-1 rounded-full bg-primary animate-pulse" style={{ height: `${height * 3}px`, animationDelay: `${index * 100}ms` }} />)}
    </div>
    <span className="text-xs tabular-nums text-foreground">{formatDuration(elapsed)}</span>
    <Button type="button" size="icon" variant="ghost" aria-label="Cancelar gravação" onClick={() => stop(true)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
    <Button type="button" size="icon" aria-label="Enviar áudio gravado" onClick={() => stop(false)}><Send className="h-4 w-4" /></Button>
  </div>;
}
