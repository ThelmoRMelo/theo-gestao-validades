import { describe, it, expect, vi } from 'vitest';
import * as db from './chatDb';
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn(() => ({ delete: () => ({ eq: async () => ({ error: null }) }) })) } }));
const message = (id: string, conversation_id: string, created_at = '2020-01-01T00:00:00.000Z'): db.ChatMessage => ({ id, conversation_id, created_at, user_id: 'test', user_name: 'Teste', message: 'Mensagem de teste', reactions: {}, deleted: false, pending_sync: false });
describe('exclusão do histórico offline-first', () => {
  it('remove card, mensagens e participantes e bloqueia sua restauração', async () => {
    const conv: db.ChatConversation = { id: 'private-deletion-test', type: 'private', created_at: '2020-01-01' };
    const participant = { id: 'participant-test', conversation_id: conv.id, user_id: 'test', created_at: '2020-01-01' };
    await db.saveConversation(conv);
    await db.saveParticipant(participant);
    await db.saveMessage(message('private-msg', conv.id));
    await db.deleteConversation(conv.id);
    await db.saveConversation(conv);
    await db.saveParticipant(participant);
    await db.bulkSaveMessages([message('private-msg', conv.id)]);
    expect(await db.getConversation(conv.id)).toBeUndefined();
    expect(await db.getParticipants(conv.id)).toEqual([]);
    expect(await db.getMessages(conv.id)).toEqual([]);
  });
  it('limpa o global sem eliminar o canal, bloqueia mensagens antigas e aceita novas', async () => {
    await db.saveMessage(message('old-global', db.GLOBAL_CONVERSATION_ID));
    await db.deleteConversation(db.GLOBAL_CONVERSATION_ID);
    await db.bulkSaveMessages([message('old-global', db.GLOBAL_CONVERSATION_ID)]);
    expect(await db.getMessages(db.GLOBAL_CONVERSATION_ID)).toEqual([]);
    expect(await db.getConversation(db.GLOBAL_CONVERSATION_ID)).toBeDefined();
    expect(await db.saveMessage(message('new-global', db.GLOBAL_CONVERSATION_ID, '2099-01-01T00:00:00.000Z'))).toBe(true);
    expect((await db.getMessages(db.GLOBAL_CONVERSATION_ID)).map(m => m.id)).toEqual(['new-global']);
  });
});

it('limpeza em lote remove todas as privadas selecionadas e mantém o canal global', async () => {
  const { clearAllConversations } = await import('./chatSync');
  for (const id of ['bulk-one', 'bulk-two']) {
    await db.saveConversation({ id, type: 'private', created_at: '2020-01-01' });
    await db.saveMessage(message(id, id));
  }
  await clearAllConversations(['bulk-one', 'bulk-two', db.GLOBAL_CONVERSATION_ID]);
  for (const id of ['bulk-one', 'bulk-two']) {
    expect(await db.getConversation(id)).toBeUndefined();
    expect(await db.getMessages(id)).toEqual([]);
    expect(await db.saveMessage(message(id, id, '2099-01-01T00:00:00.000Z'))).toBe(false);
  }
  expect(await db.getConversation(db.GLOBAL_CONVERSATION_ID)).toBeDefined();
});
