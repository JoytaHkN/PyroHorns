import type { Automation } from '@/lib/automations';
import { deleteChatImages } from '@/lib/chat-images';
import type { MoneyRecord } from '@/lib/finanzas';
import type { Doc, DocChunk } from '@/lib/documents';
import { create } from 'zustand';
import type { ChatRepo, ConversationMeta } from '@/db/repo';
import { fold } from '@/db/repo';
import { log } from '@/lib/log';
import { scopeOf, type ProfileScope } from '@/data/profile';
import type { AgendaEvent, AgendaItem, AgentSnapshot, ChatData, Conversation, Message, Project, ProfileEntry, LearnedPhrase, Summary } from '@/types/chat';

export type { AgentSnapshot, Conversation, Message, Project } from '@/types/chat';

export const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/* ---------- Persistencia: cola en orden + escritura agrupada durante el streaming ---------- */

let repo: ChatRepo | null = null;
let queue: Promise<void> = Promise.resolve();
const timers = new Map<string, ReturnType<typeof setTimeout>>();
/** Durante el streaming, como mucho una escritura por mensaje cada este intervalo. */
export const STREAM_WRITE_MS = 400;

export function attachRepo(r: ChatRepo | null) {
  repo = r;
}

function enqueue(op: (r: ChatRepo) => Promise<unknown>) {
  const r = repo;
  if (!r) return;
  queue = queue.then(() => op(r)).then(
    () => undefined,
    (e: unknown) => log.error('db.write', e),
  );
}

/** Escribe ya todo lo pendiente (al pasar a segundo plano y en las pruebas). */
export async function flushWrites(): Promise<void> {
  for (const [id, t] of timers) {
    clearTimeout(t);
    timers.delete(id);
    writeMessageNow(id);
  }
  await queue;
}

const metaOf = ({ messages: _m, ...meta }: Conversation): ConversationMeta => meta;

function findMessage(msgId: string): Message | undefined {
  for (const c of useChat.getState().conversations) {
    const m = c.messages.find((x) => x.id === msgId);
    if (m) return m;
  }
  return undefined;
}

function writeMessageNow(msgId: string) {
  const m = findMessage(msgId);
  if (m) enqueue((r) => r.updateMessage(m));
}

function scheduleMessageWrite(msgId: string, immediate: boolean) {
  const t = timers.get(msgId);
  if (t) clearTimeout(t);
  timers.delete(msgId);
  if (immediate) writeMessageNow(msgId);
  else
    timers.set(
      msgId,
      setTimeout(() => {
        timers.delete(msgId);
        writeMessageNow(msgId);
      }, STREAM_WRITE_MS),
    );
}

const isFinal = (m: Message) => m.status === undefined || m.status === 'done' || m.status === 'stopped' || m.status === 'error';

/* ---------- Store ---------- */

interface ChatState {
  conversations: Conversation[];
  projects: Project[];
  activeId: string | null;
  /** Notas y tareas del asistente. */
  items: AgendaItem[];
  events: AgendaEvent[];
  /** P96 (A2): formas de decir aprendidas. */
  learned: LearnedPhrase[];
  saveLearned: (entry: LearnedPhrase) => void;
  /** Los cuatro borrados devuelven cómo deshacerlos. */
  removeLearned: (id: string) => () => void;
  docs: Doc[];
  automations: Automation[];
  money: MoneyRecord[];
  saveMoney: (r: MoneyRecord) => void;
  removeMoney: (id: string) => void;
  saveAutomation: (a: Automation) => void;
  removeAutomation: (id: string) => void;
  saveDoc: (doc: Doc, chunks?: DocChunk[]) => void;
  removeDoc: (id: string) => void;
  saveEvent: (event: AgendaEvent) => void;
  removeEvent: (id: string) => void;
  saveItem: (item: AgendaItem) => void;
  removeItem: (id: string) => () => void;
  /** Lo que el usuario sabe de sí mismo y quiere que el asistente tenga en cuenta (P55-A). */
  profile: ProfileEntry[];
  addProfile: (text: string) => void;
  /** Pone o cambia un campo del formulario; texto vacío lo quita. */
  setProfileField: (field: string, text: string) => void;
  removeProfile: (id: string) => () => void;
  /** Una nota libre: que el asistente la use o no. */
  setProfileShare: (id: string, share: boolean) => void;
  /** Borra de un apartado todo lo guardado (identidad o contexto). Devuelve lo borrado para poder reponerlo. */
  clearProfile: (scope: ProfileScope) => ProfileEntry[];
  hydrate: (data: ChatData) => void;
  newConversation: (agent: AgentSnapshot, projectId?: string | null) => string;
  select: (id: string | null) => void;
  remove: (id: string) => void;
  removeAll: () => void;
  rename: (id: string, title: string) => void;
  /** Guarda un resumen; se conservan los dos últimos (el que se usa y el preparado para el próximo recorte). */
  addSummary: (convId: string, summary: Summary) => void;
  addMessage: (convId: string, msg: Message) => void;
  /** Conversación nueva con los mensajes hasta `msgId` (incluido). Devuelve su id, o null si no existe. */
  branch: (convId: string, msgId: string) => string | null;
  patchMessage: (convId: string, msgId: string, patch: Partial<Message> | ((m: Message) => Partial<Message>)) => void;
  setAgent: (convId: string, agent: AgentSnapshot) => void;
  addProject: (name: string) => string;
  removeProject: (id: string) => () => void;
}

const touch = (c: Conversation, patch: Partial<Conversation>): Conversation => ({ ...c, ...patch, updatedAt: Date.now() });

export const useChat = create<ChatState>()((set, get) => ({
  conversations: [],
  projects: [],
  activeId: null,
  items: [],
  events: [],
  learned: [],
  docs: [],
  automations: [],
  money: [],
  saveMoney: (r) => {
    set((s) => ({ money: [...s.money.filter((x) => x.id !== r.id), r] }));
    enqueue((repo) => repo.saveMoney(r));
  },
  removeMoney: (id) => {
    set((s) => ({ money: s.money.filter((x) => x.id !== id) }));
    enqueue((repo) => repo.deleteMoney(id));
  },
  saveAutomation: (a) => {
    set((s) => ({ automations: [...s.automations.filter((x) => x.id !== a.id), a].sort((x, y) => x.createdAt - y.createdAt) }));
    enqueue((r) => r.saveAutomation(a));
  },
  removeAutomation: (id) => {
    set((s) => ({ automations: s.automations.filter((x) => x.id !== id) }));
    enqueue((r) => r.deleteAutomation(id));
  },
  saveDoc: (doc, chunks) => {
    set((s) => ({ docs: [...s.docs.filter((d) => d.id !== doc.id), doc].sort((a, b) => a.createdAt - b.createdAt) }));
    enqueue((r) => r.saveDoc(doc, chunks));
  },
  removeDoc: (id) => {
    set((s) => ({ docs: s.docs.filter((d) => d.id !== id) }));
    enqueue((r) => r.deleteDoc(id));
  },
  saveLearned: (entry) => {
    set((s) => ({ learned: s.learned.some((l) => l.id === entry.id) ? s.learned.map((l) => (l.id === entry.id ? entry : l)) : [...s.learned, entry] }));
    enqueue((r) => r.saveLearned(entry));
  },
  removeLearned: (id) => {
    const old = get().learned.find((l) => l.id === id);
    set((s) => ({ learned: s.learned.filter((l) => l.id !== id) }));
    enqueue((r) => r.deleteLearned(id));
    return () => void (old && get().saveLearned(old));
  },

  saveEvent: (event) => {
    set((s) => ({
      events: (s.events.some((e) => e.id === event.id) ? s.events.map((e) => (e.id === event.id ? event : e)) : [...s.events, event]).sort((a, b) => a.start - b.start),
    }));
    enqueue((r) => r.saveEvent(event));
  },

  removeEvent: (id) => {
    set((s) => ({ events: s.events.filter((e) => e.id !== id) }));
    enqueue((r) => r.deleteEvent(id));
  },

  saveItem: (item) => {
    set((s) => ({
      items: s.items.some((i) => i.id === item.id) ? s.items.map((i) => (i.id === item.id ? item : i)) : [...s.items, item],
    }));
    enqueue((r) => r.saveItem(item));
  },

  removeItem: (id) => {
    const old = get().items.find((i) => i.id === id);
    set((s) => ({ items: s.items.filter((i) => i.id !== id) }));
    enqueue((r) => r.deleteItem(id));
    return () => void (old && get().saveItem(old));
  },

  profile: [],
  addProfile: (text) => {
    const clean = text.replace(/\s+/g, ' ').trim().slice(0, 300);
    if (!clean) return;
    const entry: ProfileEntry = { id: uid(), text: clean, createdAt: Date.now() };
    set((s) => ({ profile: [...s.profile, entry] }));
    enqueue((r) => r.saveProfile(entry));
  },
  setProfileField: (field, text) => {
    const clean = text.replace(/\s+/g, ' ').trim().slice(0, 300);
    const old = get().profile.find((p) => p.field === field);
    if (old) {
      enqueue((r) => r.deleteProfile(old.id));
      set((s) => ({ profile: s.profile.filter((p) => p.id !== old.id) }));
    }
    if (!clean) return;
    const entry: ProfileEntry = { id: uid(), text: clean, createdAt: Date.now(), field };
    set((s) => ({ profile: [...s.profile, entry] }));
    enqueue((r) => r.saveProfile(entry));
  },
  removeProfile: (id) => {
    const old = get().profile.find((p) => p.id === id);
    set((s) => ({ profile: s.profile.filter((p) => p.id !== id) }));
    enqueue((r) => r.deleteProfile(id));
    return () => {
      if (!old) return;
      set((s) => ({ profile: [...s.profile, old] }));
      enqueue((r) => r.saveProfile(old));
    };
  },

  setProfileShare: (id, share) => {
    const old = get().profile.find((p) => p.id === id);
    if (!old || old.field) return; // solo las notas libres; los datos se controlan por apartado
    const next: ProfileEntry = share ? (({ share: _s, ...rest }) => rest)(old) : { ...old, share: false };
    set((s) => ({ profile: s.profile.map((p) => (p.id === id ? next : p)) }));
    enqueue((r) => r.saveProfile(next));
  },
  clearProfile: (scope) => {
    const gone = get().profile.filter((p) => scopeOf(p.field) === scope);
    set((s) => ({ profile: s.profile.filter((p) => scopeOf(p.field) !== scope) }));
    for (const p of gone) enqueue((r) => r.deleteProfile(p.id));
    return gone;
  },

  hydrate: (data) =>
    set({
      items: data.items ?? [],
      events: [...(data.events ?? [])].sort((a, b) => a.start - b.start),
      profile: data.profile ?? [],
      learned: data.learned ?? [],
      docs: data.docs ?? [],
      automations: data.automations ?? [],
      money: data.money ?? [],
      conversations: [...data.conversations].sort((a, b) => b.updatedAt - a.updatedAt),
      projects: data.projects,
      activeId: null,
    }),

  newConversation: (agent, projectId = null) => {
    const id = uid();
    const now = Date.now();
    const conv: Conversation = { id, title: 'Nueva conversación', projectId, createdAt: now, updatedAt: now, agent, messages: [] };
    set((s) => ({ conversations: [conv, ...s.conversations], activeId: id }));
    enqueue((r) => r.saveConversation(metaOf(conv)));
    return id;
  },

  select: (activeId) => set({ activeId }),

  remove: (id) => {
    deleteChatImages(get().conversations.find((c) => c.id === id)?.messages.map((m) => m.id) ?? []);
    set((s) => ({
      conversations: s.conversations.filter((c) => c.id !== id),
      activeId: s.activeId === id ? null : s.activeId,
    }));
    enqueue((r) => r.deleteConversation(id));
  },

  removeAll: () => {
    deleteChatImages(get().conversations.flatMap((c) => c.messages.map((m) => m.id)));
    set({ conversations: [], activeId: null });
    enqueue((r) => r.deleteAll());
  },

  rename: (id, title) => {
    set((s) => ({ conversations: s.conversations.map((c) => (c.id === id ? touch(c, { title }) : c)) }));
    const c = get().conversations.find((x) => x.id === id);
    if (c) enqueue((r) => r.saveConversation(metaOf(c)));
  },

  branch: (convId, msgId) => {
    const source = get().conversations.find((c) => c.id === convId);
    const end = source ? source.messages.findIndex((m) => m.id === msgId) : -1;
    if (!source || end < 0) return null;
    const copies = source.messages.slice(0, end + 1).map((m) => ({ ...m, id: uid() }));
    const id = get().newConversation(source.agent, source.projectId);
    get().rename(id, `${source.title} (rama)`);
    for (const m of copies) get().addMessage(id, m);
    return id;
  },

  addSummary: (convId, summary) => {
    set((s) => ({
      conversations: s.conversations.map((c) => (c.id === convId ? { ...c, summaries: [...(c.summaries ?? []), summary].slice(-2) } : c)),
    }));
    const c = get().conversations.find((x) => x.id === convId);
    if (c) enqueue((r) => r.saveConversation(metaOf(c)));
  },

  addMessage: (convId, msg) => {
    set((s) => ({
      conversations: s.conversations.map((c) => (c.id === convId ? touch(c, { messages: [...c.messages, msg] }) : c)),
    }));
    enqueue((r) => r.insertMessage(convId, msg));
  },

  patchMessage: (convId, msgId, patch) => {
    let updated: Message | undefined;
    set((s) => ({
      conversations: s.conversations.map((c) =>
        c.id !== convId
          ? c
          : {
              ...c,
              messages: c.messages.map((m) => {
                if (m.id !== msgId) return m;
                updated = { ...m, ...(typeof patch === 'function' ? patch(m) : patch) };
                return updated;
              }),
            },
      ),
    }));
    if (updated) scheduleMessageWrite(msgId, isFinal(updated));
  },

  setAgent: (convId, agent) => {
    set((s) => ({ conversations: s.conversations.map((c) => (c.id === convId ? { ...c, agent } : c)) }));
    const c = get().conversations.find((x) => x.id === convId);
    if (c) enqueue((r) => r.saveConversation(metaOf(c)));
  },

  addProject: (name) => {
    const p: Project = { id: uid(), name, createdAt: Date.now() };
    set((s) => ({ projects: [...s.projects, p] }));
    enqueue((r) => r.saveProject(p));
    return p.id;
  },

  removeProject: (id) => {
    const project = get().projects.find((p) => p.id === id);
    const members = new Set(get().conversations.filter((c) => c.projectId === id).map((c) => c.id));
    set((s) => ({
      projects: s.projects.filter((p) => p.id !== id),
      conversations: s.conversations.map((c) => (c.projectId === id ? { ...c, projectId: null } : c)),
    }));
    enqueue((r) => r.deleteProject(id));
    return () => {
      if (!project) return;
      set((s) => ({
        projects: [...s.projects, project],
        conversations: s.conversations.map((c) => (members.has(c.id) ? { ...c, projectId: id } : c)),
      }));
      enqueue((r) => r.saveProject(project));
      for (const c of get().conversations) if (members.has(c.id)) enqueue((r) => r.saveConversation(metaOf(c)));
    };
  },
}));

export const useActiveConversation = () => useChat((s) => s.conversations.find((c) => c.id === s.activeId) ?? null);

/** Fragmentos de los documentos activos (de la base; solo se leen al preguntar). */
export async function activeDocChunks(): Promise<DocChunk[]> {
  if (!repo) return [];
  await flushWrites();
  return repo.activeChunks();
}

/** Los fragmentos de un documento, para exportar su biblioteca. */
export async function chunksOfDoc(docId: string): Promise<DocChunk[]> {
  if (!repo) return [];
  await flushWrites();
  return repo.chunksOf(docId);
}

/** Busca en títulos y mensajes (FTS5 en Android). Sin base adjunta, busca en memoria. */
export async function searchConversations(term: string): Promise<string[]> {
  if (!term.trim()) return [];
  if (repo) {
    await flushWrites();
    return repo.search(term);
  }
  const t = fold(term.trim());
  return useChat
    .getState()
    .conversations.filter((c) => fold(c.title).includes(t) || c.messages.some((m) => fold(m.content).includes(t)))
    .map((c) => c.id);
}
