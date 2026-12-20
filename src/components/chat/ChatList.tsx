import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, MessageCircle, Users, Plus, Globe, Trash2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { useApp } from '@/contexts/AppContext';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/components/ui/alert-dialog';
import * as chatDb from '@/lib/chatDb';
import * as chatSync from '@/lib/chatSync';
import type { ChatConversation, ChatParticipant } from '@/lib/chatDb';

interface ConversationWithDetails extends ChatConversation {
  participants?: ChatParticipant[];
  lastMessage?: string;
  unreadCount?: number;
}

interface ChatListProps {
  onSelectConversation: (conversationId: string, type: 'global' | 'private', title: string) => void;
  onCreatePrivate: () => void;
}

const ChatList = ({ onSelectConversation, onCreatePrivate }: ChatListProps) => {
  const navigate = useNavigate();
  const { user, isOnline } = useApp();
  const [conversations, setConversations] = useState<ConversationWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const loadVersion = useRef(0);
  const [deleteTarget, setDeleteTarget] = useState<ConversationWithDetails | 'all' | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    loadConversations();
    chatSync.downloadChatFromCloud().then(() => { if (active) loadConversations(); });
    return () => { active = false; };
  }, [user]);

  const loadConversations = async () => {
    if (!user) return;
    
    const version = ++loadVersion.current;
    setLoading(true);
    
    try {
      // Carregar conversa global
      const globalConv = await chatDb.getConversation(chatDb.GLOBAL_CONVERSATION_ID);
      const globalMessages = await chatDb.getMessages(chatDb.GLOBAL_CONVERSATION_ID, 1);
      
      const convList: ConversationWithDetails[] = [];
      
      if (globalConv) {
        convList.push({
          ...globalConv,
          lastMessage: globalMessages[0]?.message || 'Nenhuma mensagem ainda',
        });
      }

      // Carregar conversas privadas do usuário
      const privateConvs = await chatDb.getPrivateConversations();
      
      for (const conv of privateConvs) {
        const participants = await chatDb.getParticipants(conv.id);
        const otherParticipant = participants.find(p => p.user_id !== user.local_user_id);
        const messages = await chatDb.getMessages(conv.id, 1);
        
        convList.push({
          ...conv,
          participants,
          lastMessage: messages[0]?.message || 'Nenhuma mensagem ainda',
        });
      }

      if (version === loadVersion.current) setConversations(convList);
    } catch (error) {
      console.error('Erro ao carregar conversas:', error);
    } finally {
      if (version === loadVersion.current) setLoading(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    ++loadVersion.current;
    setDeleting(true);
    try {
      if (deleteTarget === 'all') {
        await chatSync.clearAllConversations(conversations.map(c => c.id));
      } else {
        await chatSync.deleteConversation(deleteTarget.id);
      }
      await loadConversations();
      setDeleteTarget(null);
      toast.success('Histórico removido deste dispositivo');
    } catch (error) {
      console.error('Erro ao excluir histórico:', error);
      toast.error('Não foi possível concluir a exclusão. Tente novamente.');
    } finally {
      setDeleting(false);
    }
  };

  const getConversationTitle = (conv: ConversationWithDetails) => {
    if (conv.type === 'global') {
      return 'Chat Global';
    }
    
    const otherParticipant = conv.participants?.find(p => p.user_id !== user?.local_user_id);
    return otherParticipant?.user_name || 'Conversa Privada';
  };

  const getConversationIcon = (conv: ConversationWithDetails) => {
    if (conv.type === 'global') {
      return <Globe className="w-6 h-6 text-cyan" />;
    }
    return <Users className="w-6 h-6 text-primary" />;
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="header-gradient flex items-center gap-4">
        <button 
          onClick={() => navigate('/')}
          className="w-10 h-10 rounded-xl bg-primary-foreground/20 flex items-center justify-center"
        >
          <ArrowLeft className="w-5 h-5 text-primary-foreground" />
        </button>
        <div className="flex-1">
          <h1 className="font-display text-xl font-bold text-primary-foreground flex items-center gap-2">
            <MessageCircle className="w-5 h-5" />
            Conversas
          </h1>
          <p className="text-primary-foreground/80 text-sm">
            {isOnline ? 'Online' : 'Offline'}
          </p>
        </div>
        <Button
          onClick={() => setDeleteTarget('all')}
          aria-label="Limpar todas as conversas"
          disabled={loading || deleting || conversations.length === 0}
          variant="ghost"
          size="icon"
          className="shrink-0 text-primary-foreground hover:bg-primary-foreground/20"
        >
          <Trash2 className="w-5 h-5" />
        </Button>
        <Button
          aria-label="Nova conversa"
          onClick={onCreatePrivate}
          variant="ghost"
          size="icon"
          className="text-primary-foreground hover:bg-primary-foreground/20"
        >
          <Plus className="w-5 h-5" />
        </Button>
      </header>

      <div className="px-4 pt-4">
        <Button onClick={() => navigate('/chat/atendimentos')} variant="outline" className="w-full">
          <MessageCircle className="w-4 h-4" /> Central de Atendimentos
        </Button>
      </div>
      <AlertDialog open={deleteTarget !== null} onOpenChange={open => { if (!open && !deleting) setDeleteTarget(null); }}>
        <AlertDialogContent className="w-[calc(100%-2rem)] rounded-xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{deleteTarget === 'all' ? 'Limpar todas as conversas?' : deleteTarget?.type === 'global' ? 'Limpar histórico do Chat Global?' : 'Excluir conversa?'}</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget === 'all'
                ? 'As conversas privadas desta lista serão removidas e sua exclusão será enviada à nuvem quando houver conexão. O histórico do Chat Global será limpo somente neste dispositivo; o canal continuará disponível.'
                : deleteTarget?.type === 'global'
                  ? 'As mensagens anteriores serão removidas deste dispositivo. O canal continuará disponível para novas mensagens; o histórico de outras pessoas não será apagado.'
                  : 'A conversa e suas mensagens serão removidas deste dispositivo. A exclusão da conversa também será enviada à nuvem quando houver conexão.'}
              {' '}Esta ação não pode ser desfeita neste dispositivo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction disabled={deleting} onClick={event => { event.preventDefault(); void confirmDelete(); }} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {deleting ? 'Excluindo...' : 'Confirmar exclusão'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {/* Lista de conversas */}
      <div className="flex-1 p-4 space-y-3">
        {loading ? (
          <div className="flex items-center justify-center py-10">
            <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full" />
          </div>
        ) : (
          conversations.map((conv, index) => (
            <motion.div
              key={conv.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1 }}
              className="w-full glass-card flex items-center gap-1 overflow-hidden"
            >
              <button
                onClick={() => onSelectConversation(conv.id, conv.type, getConversationTitle(conv))}
                className="flex flex-1 min-w-0 items-center gap-4 p-4 text-left hover:bg-muted/50 transition-colors"
              >
              <div className="w-12 h-12 shrink-0 rounded-full bg-muted flex items-center justify-center">
                {getConversationIcon(conv)}
              </div>
              
              <div className="flex-1 min-w-0">
                <h3 className="font-medium text-foreground truncate">
                  {getConversationTitle(conv)}
                </h3>
                <p className="text-sm text-muted-foreground truncate">
                  {conv.lastMessage}
                </p>
              </div>

              {conv.unreadCount && conv.unreadCount > 0 && (
                <div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center">
                  <span className="text-xs text-primary-foreground font-bold">
                    {conv.unreadCount}
                  </span>
                </div>
              )}
              </button>
              <Button
                variant="ghost"
                size="icon"
                disabled={deleting}
                aria-label={conv.type === 'global' ? 'Limpar histórico do Chat Global' : `Excluir conversa com ${getConversationTitle(conv)}`}
                onClick={() => setDeleteTarget(conv)}
                className="shrink-0 mr-2 text-destructive hover:text-destructive"
              >
                <Trash2 className="w-5 h-5" />
              </Button>
            </motion.div>
          ))
        )}

        {!loading && conversations.length === 0 && (
          <div className="text-center py-10">
            <MessageCircle className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground">Nenhuma conversa ainda</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatList;
