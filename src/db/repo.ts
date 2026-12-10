import type { Automation } from '@/lib/automations';
import type { MoneyRecord } from '@/lib/finanzas';
import type { Doc, DocChunk } from '@/lib/documents';
import type { AgendaEvent, AgendaItem, ChatData, Conversation, Message, Project, ProfileEntry, LearnedPhrase } from '@/types/chat';

export type ConversationMeta = Omit<Conversation, 'messages'>;

/** Persistencia de conversaciones. Android: SQLite cifrado (S7). Web (visor): navegador. */
export interface ChatRepo {
  loadAll(): Promise<ChatData>;
  saveConversation(meta: ConversationMeta): Promise<void>;
  deleteConversation(id: string): Promise<void>;
  /** Inserta el mensaje y actualiza `updated_at` de la conversación. */
  insertMessage(conversationId: string, m: Message): Promise<void>;
  updateMessage(m: Message): Promise<void>;
  saveProject(p: Project): Promise<void>;
  /** Borra el proyecto; sus conversaciones quedan sin proyecto. */
  deleteProject(id: string): Promise<void>;
  /** Borra las conversaciones (las notas y tareas se conservan). */
  deleteAll(): Promise<void>;
  saveItem(item: AgendaItem): Promise<void>;
  deleteItem(id: string): Promise<void>;
  saveEvent(event: AgendaEvent): Promise<void>;
  deleteEvent(id: string): Promise<void>;
  saveProfile(entry: ProfileEntry): Promise<void>;
  saveLearned(entry: LearnedPhrase): Promise<void>;
  deleteLearned(id: string): Promise<void>;
  /** Guarda un documento; con fragmentos, reemplaza los que hubiera. */
  saveDoc(doc: Doc, chunks?: DocChunk[]): Promise<void>;
  chunksOf(docId: string): Promise<DocChunk[]>;
  deleteDoc(id: string): Promise<void>;
  saveAutomation(a: Automation): Promise<void>;
  deleteAutomation(id: string): Promise<void>;
  saveMoney(record: MoneyRecord): Promise<void>;
  deleteMoney(id: string): Promise<void>;
  /** Fragmentos de los documentos activos. */
  activeChunks(): Promise<DocChunk[]>;
  deleteProfile(id: string): Promise<void>;
  /** Ids de conversaciones cuyo título o mensajes contienen el texto. */
  search(term: string): Promise<string[]>;
}

/** Un streaming interrumpido por cierre de la app no debe quedar "pensando" para siempre. */
export function settleStatus(m: Message): Message {
  return m.status === 'thinking' || m.status === 'streaming' ? { ...m, status: 'interrupted' } : m;
}

/** Comparación sin mayúsculas ni tildes, para búsquedas en memoria. */
export const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
