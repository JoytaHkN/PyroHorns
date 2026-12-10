import type { Automation } from '@/lib/automations';
import type { MoneyRecord } from '@/lib/finanzas';
import type { Doc, DocChunk } from '@/lib/documents';
import type { AgendaEvent, AgendaItem, ChatData, Conversation, LearnedPhrase, Message, Project, ProfileEntry } from '@/types/chat';
import { fold, settleStatus, type ChatRepo, type ConversationMeta } from './repo';

/** Almacén clave-valor síncrono (localStorage en el navegador; un mapa en memoria en las pruebas). */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const memoryStore = (): KeyValueStore => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
};

const KEY = 'pyrohorns-chat-v1';

/**
 * Repositorio del visor web (D4): guarda en el navegador. El cifrado de S7 aplica a Android;
 * en la web no hay almacén seguro.
 */
export class LocalChatRepo implements ChatRepo {
  private data: ChatData;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly store: KeyValueStore,
    private readonly saveDelayMs = 300,
  ) {
    let parsed: ChatData = { conversations: [], projects: [] };
    try {
      const raw = store.getItem(KEY);
      if (raw) parsed = JSON.parse(raw) as ChatData;
    } catch {
      // Datos dañados: se empieza vacío.
    }
    this.data = parsed;
  }

  private save() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), this.saveDelayMs);
  }

  /** Escribe ya los cambios pendientes. */
  flush() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    try {
      this.store.setItem(KEY, JSON.stringify(this.data));
    } catch {
      // Navegador sin espacio o en modo privado: se sigue en memoria.
    }
  }

  private conv(id: string): Conversation | undefined {
    return this.data.conversations.find((c) => c.id === id);
  }

  async loadAll(): Promise<ChatData> {
    return {
      conversations: [...this.data.conversations]
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map((c) => ({ ...c, messages: c.messages.map(settleStatus) })),
      projects: [...this.data.projects],
      items: [...(this.data.items ?? [])],
      events: [...(this.data.events ?? [])],
      profile: [...(this.data.profile ?? [])],
      learned: [...(this.data.learned ?? [])],
      docs: [...(this.data.docs ?? [])],
      automations: [...(this.data.automations ?? [])],
      money: [...(this.data.money ?? [])],
    };
  }

  async saveConversation(meta: ConversationMeta): Promise<void> {
    const c = this.conv(meta.id);
    if (c) Object.assign(c, meta);
    else this.data.conversations.push({ ...meta, messages: [] });
    this.save();
  }

  async deleteConversation(id: string): Promise<void> {
    this.data.conversations = this.data.conversations.filter((c) => c.id !== id);
    this.save();
  }

  async insertMessage(conversationId: string, m: Message): Promise<void> {
    const c = this.conv(conversationId);
    if (!c) return;
    c.messages.push({ ...m });
    c.updatedAt = Math.max(c.updatedAt, m.createdAt);
    this.save();
  }

  async updateMessage(m: Message): Promise<void> {
    for (const c of this.data.conversations) {
      const i = c.messages.findIndex((x) => x.id === m.id);
      if (i >= 0) {
        c.messages[i] = { ...m };
        this.save();
        return;
      }
    }
  }

  async saveProject(p: Project): Promise<void> {
    const i = this.data.projects.findIndex((x) => x.id === p.id);
    if (i >= 0) this.data.projects[i] = { ...p };
    else this.data.projects.push({ ...p });
    this.save();
  }

  async deleteProject(id: string): Promise<void> {
    this.data.projects = this.data.projects.filter((p) => p.id !== id);
    for (const c of this.data.conversations) if (c.projectId === id) c.projectId = null;
    this.save();
  }

  async deleteAll(): Promise<void> {
    this.data.conversations = [];
    this.save();
  }

  async saveProfile(entry: ProfileEntry): Promise<void> {
    const list = (this.data.profile ??= []);
    const i = list.findIndex((x) => x.id === entry.id);
    if (i >= 0) list[i] = { ...entry };
    else list.push({ ...entry });
  }

  async deleteProfile(id: string): Promise<void> {
    this.data.profile = (this.data.profile ?? []).filter((x) => x.id !== id);
  }

  async saveItem(item: AgendaItem): Promise<void> {
    const items = (this.data.items ??= []);
    const i = items.findIndex((x) => x.id === item.id);
    if (i >= 0) items[i] = { ...item };
    else items.push({ ...item });
    this.save();
  }

  async saveEvent(event: AgendaEvent): Promise<void> {
    const events = (this.data.events ??= []);
    const i = events.findIndex((x) => x.id === event.id);
    if (i >= 0) events[i] = { ...event };
    else events.push({ ...event });
    this.save();
  }

  async saveLearned(l: LearnedPhrase): Promise<void> {
    const list = (this.data.learned ??= []);
    const i = list.findIndex((x) => x.id === l.id);
    if (i >= 0) list[i] = { ...l };
    else list.push({ ...l });
    this.save();
  }

  async saveDoc(doc: Doc, chunks?: DocChunk[]): Promise<void> {
    this.data.docs = [...(this.data.docs ?? []).filter((x) => x.id !== doc.id), { ...doc }];
    if (chunks) this.data.docChunks = [...(this.data.docChunks ?? []).filter((x) => x.docId !== doc.id), ...chunks];
    this.save();
  }

  async chunksOf(docId: string): Promise<DocChunk[]> {
    return (this.data.docChunks ?? []).filter((c) => c.docId === docId);
  }

  async deleteDoc(id: string): Promise<void> {
    this.data.docs = (this.data.docs ?? []).filter((x) => x.id !== id);
    this.data.docChunks = (this.data.docChunks ?? []).filter((x) => x.docId !== id);
    this.save();
  }

  async activeChunks(): Promise<DocChunk[]> {
    const active = new Set((this.data.docs ?? []).filter((d) => d.active).map((d) => d.id));
    return (this.data.docChunks ?? []).filter((c) => active.has(c.docId));
  }

  async saveMoney(r: MoneyRecord): Promise<void> {
    this.data.money = [...(this.data.money ?? []).filter((x) => x.id !== r.id), { ...r }];
    this.save();
  }

  async deleteMoney(id: string): Promise<void> {
    this.data.money = (this.data.money ?? []).filter((x) => x.id !== id);
    this.save();
  }

  async saveAutomation(a: Automation): Promise<void> {
    this.data.automations = [...(this.data.automations ?? []).filter((x) => x.id !== a.id), { ...a }];
    this.save();
  }

  async deleteAutomation(id: string): Promise<void> {
    this.data.automations = (this.data.automations ?? []).filter((x) => x.id !== id);
    this.save();
  }

  async deleteLearned(id: string): Promise<void> {
    this.data.learned = (this.data.learned ?? []).filter((x) => x.id !== id);
    this.save();
  }

  async deleteEvent(id: string): Promise<void> {
    this.data.events = (this.data.events ?? []).filter((x) => x.id !== id);
    this.save();
  }

  async deleteItem(id: string): Promise<void> {
    this.data.items = (this.data.items ?? []).filter((x) => x.id !== id);
    this.save();
  }

  async search(term: string): Promise<string[]> {
    const t = fold(term.trim());
    if (!t) return [];
    return this.data.conversations
      .filter((c) => fold(c.title).includes(t) || c.messages.some((m) => fold(m.content).includes(t)))
      .map((c) => c.id);
  }
}
