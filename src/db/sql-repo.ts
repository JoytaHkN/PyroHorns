import type { Automation } from '@/lib/automations';
import type { MoneyRecord } from '@/lib/finanzas';
import type { Doc, DocChunk } from '@/lib/documents';
import type { ToolPermission } from '@/lib/tools';
import type { ModeId } from '@/data/agents';
import type { AgendaEvent, AgendaItem, KeepMeta, ChatData, Conversation, Message, MessageStatus, Project, ToolCall, Usage, WebInfo, ProfileEntry, LearnedPhrase } from '@/types/chat';
import type { ProcessStep } from '@/lib/process-steps';
import { fold, settleStatus, type ChatRepo, type ConversationMeta } from './repo';
import type { SqlDb } from './sql';

interface ConversationRow {
  id: string;
  title: string;
  project_id: string | null;
  created_at: number;
  updated_at: number;
  mode: string;
  deep: number;
  model_id: string;
  summaries: string | null;
  tools: string | null;
}

interface MessageRow {
  id: string;
  conversation_id: string;
  role: string;
  content: string;
  thinking: string | null;
  status: string | null;
  think_ms: number | null;
  model_id: string | null;
  usage: string | null;
  tool_calls: string | null;
  feedback: string | null;
  web: string | null;
  assist: string | null;
  heard: string | null;
  steps: string | null;
  created_at: number;
}

const parseJson = <T>(s: string | null): T | undefined => {
  if (!s) return undefined;
  try {
    return JSON.parse(s) as T;
  } catch {
    return undefined;
  }
};

function toMessage(r: MessageRow): Message {
  const m: Message = {
    id: r.id,
    role: r.role === 'user' ? 'user' : 'assistant',
    content: r.content,
    createdAt: r.created_at,
  };
  if (r.status) m.status = r.status as MessageStatus;
  if (r.think_ms != null) m.thinkMs = r.think_ms;
  if (r.thinking) m.thinking = r.thinking;
  if (r.model_id) m.modelId = r.model_id;
  const usage = parseJson<Usage>(r.usage);
  if (usage) m.usage = usage;
  const calls = parseJson<ToolCall[]>(r.tool_calls);
  if (calls?.length) m.toolCalls = calls;
  if (r.feedback === 'up' || r.feedback === 'down') m.feedback = r.feedback;
  const web = parseJson<WebInfo>(r.web);
  if (web) m.web = web;
  if (r.assist) m.assist = r.assist;
  if (r.heard) m.heard = r.heard;
  const steps = parseJson<ProcessStep[]>(r.steps);
  if (steps?.length) m.steps = steps;
  return settleStatus(m);
}

/** Convierte texto libre en una consulta FTS5 segura: cada palabra entre comillas y como prefijo. */
export function ftsQuery(term: string): string {
  return term
    .trim()
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w))
    .map((w) => `"${w.replace(/"/g, '""')}"*`)
    .join(' ');
}

const likePattern = (term: string) => `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export class SqlChatRepo implements ChatRepo {
  constructor(
    private readonly db: SqlDb,
    private readonly fts: boolean,
  ) {}

  async loadAll(): Promise<ChatData> {
    const convRows = await this.db.all<ConversationRow>('SELECT * FROM conversations ORDER BY updated_at DESC');
    const msgRows = await this.db.all<MessageRow>('SELECT * FROM messages ORDER BY rid');
    const byConv = new Map<string, Message[]>();
    for (const r of msgRows) {
      const list = byConv.get(r.conversation_id) ?? [];
      list.push(toMessage(r));
      byConv.set(r.conversation_id, list);
    }
    const conversations: Conversation[] = convRows.map((r) => ({
      id: r.id,
      title: r.title,
      projectId: r.project_id,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      agent: { mode: r.mode as ModeId, deep: r.deep === 1, modelId: r.model_id, ...(r.tools ? { tools: r.tools as ToolPermission } : {}) },
      messages: byConv.get(r.id) ?? [],
      ...(r.summaries ? { summaries: JSON.parse(r.summaries) as Conversation['summaries'] } : {}),
    }));
    const projects = await this.db.all<{ id: string; name: string; created_at: number }>(
      'SELECT * FROM projects ORDER BY created_at',
    );
    const items = await this.db.all<{ id: string; kind: string; text: string; title: string | null; updated_at: number | null; due: number | null; done: number; created_at: number; keep: string | null }>(
      'SELECT * FROM items ORDER BY created_at',
    );
    const events = await this.db.all<{ id: string; title: string; start_at: number; end_at: number; all_day: number; notes: string | null; created_at: number }>('SELECT * FROM events ORDER BY start_at');
    const profile = await this.db.all<{ id: string; texto: string; created_at: number; campo: string | null; compartir: number | null }>('SELECT * FROM perfil ORDER BY created_at');
    const learned = await this.db.all<{ id: string; heard: string; meant: string; confirmed: number; uses: number; created_at: number }>(
      'SELECT * FROM learned ORDER BY created_at',
    );
    const docs = await this.db.all<{ id: string; name: string; active: number; chunks: number; created_at: number; library: string | null; scope: string | null; source: string | null; stamp: string | null }>('SELECT * FROM docs ORDER BY created_at');
    const automations = await this.db.all<{ data: string }>('SELECT data FROM automations');
    const finance = await this.db.all<{ data: string }>('SELECT data FROM finance');
    return {
      money: finance.map((f) => JSON.parse(f.data) as MoneyRecord),
      automations: automations.map((a) => JSON.parse(a.data) as Automation).sort((a, b) => a.createdAt - b.createdAt),
      docs: docs.map((d) => ({ id: d.id, name: d.name, active: d.active === 1, chunks: d.chunks, createdAt: d.created_at, ...(d.library ? { library: d.library } : {}), scope: d.scope === 'notebook' ? 'notebook' : 'library', ...(d.source ? { source: d.source } : {}), ...(d.stamp ? { stamp: d.stamp } : {}) })),
      learned: learned.map((l) => ({ id: l.id, heard: l.heard, meant: l.meant, confirmed: l.confirmed === 1, uses: l.uses, createdAt: l.created_at })),
      profile: profile.map((p) => ({ id: p.id, text: p.texto, createdAt: p.created_at, ...(p.campo ? { field: p.campo } : {}), ...(p.compartir === 0 ? { share: false } : {}) })),
      events: events.map((e) => ({
        id: e.id,
        title: e.title,
        start: e.start_at,
        end: e.end_at,
        ...(e.all_day ? { allDay: true } : {}),
        ...(e.notes ? { notes: e.notes } : {}),
        createdAt: e.created_at,
      })),
      conversations,
      projects: projects.map((p) => ({ id: p.id, name: p.name, createdAt: p.created_at })),
      items: items.map((i) => ({
        id: i.id,
        kind: i.kind === 'task' ? 'task' : 'note',
        text: i.text,
        ...(i.title ? { title: i.title } : {}),
        ...(i.updated_at != null ? { updatedAt: i.updated_at } : {}),
        ...(i.due != null ? { due: i.due } : {}),
        ...(i.done ? { done: true } : {}),
        ...(i.keep ? { keep: JSON.parse(i.keep) as KeepMeta } : {}),
        createdAt: i.created_at,
      })),
    };
  }

  async saveConversation(c: ConversationMeta): Promise<void> {
    await this.db.run(
      `INSERT INTO conversations (id, title, project_id, created_at, updated_at, mode, deep, model_id, summaries, tools)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET title = excluded.title, project_id = excluded.project_id,
         updated_at = excluded.updated_at, mode = excluded.mode, deep = excluded.deep, model_id = excluded.model_id,
         summaries = excluded.summaries, tools = excluded.tools`,
      [c.id, c.title, c.projectId, c.createdAt, c.updatedAt, c.agent.mode, c.agent.deep ? 1 : 0, c.agent.modelId, c.summaries ? JSON.stringify(c.summaries) : null, c.agent.tools ?? null],
    );
  }

  async deleteConversation(id: string): Promise<void> {
    await this.db.run('DELETE FROM conversations WHERE id = ?', [id]);
  }

  async insertMessage(conversationId: string, m: Message): Promise<void> {
    await this.db.transaction(async () => {
      await this.db.run(
        `INSERT INTO messages (id, conversation_id, role, content, thinking, status, think_ms, model_id, usage, tool_calls, feedback, web, assist, heard, steps, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          m.id,
          conversationId,
          m.role,
          m.content,
          m.thinking ?? null,
          m.status ?? null,
          m.thinkMs ?? null,
          m.modelId ?? null,
          m.usage ? JSON.stringify(m.usage) : null,
          m.toolCalls?.length ? JSON.stringify(m.toolCalls) : null,
          m.feedback ?? null,
          m.web ? JSON.stringify(m.web) : null,
          m.assist ?? null,
          m.heard ?? null,
          m.steps?.length ? JSON.stringify(m.steps) : null,
          m.createdAt,
        ],
      );
      await this.db.run('UPDATE conversations SET updated_at = MAX(updated_at, ?) WHERE id = ?', [m.createdAt, conversationId]);
    });
  }

  async updateMessage(m: Message): Promise<void> {
    await this.db.run(
      `UPDATE messages SET content = ?, thinking = ?, status = ?, think_ms = ?, model_id = ?, usage = ?, tool_calls = ?, feedback = ?, web = ?, assist = ?, steps = ?
       WHERE id = ?`,
      [
        m.content,
        m.thinking ?? null,
        m.status ?? null,
        m.thinkMs ?? null,
        m.modelId ?? null,
        m.usage ? JSON.stringify(m.usage) : null,
        m.toolCalls?.length ? JSON.stringify(m.toolCalls) : null,
        m.feedback ?? null,
        m.web ? JSON.stringify(m.web) : null,
        m.assist ?? null,
        m.steps?.length ? JSON.stringify(m.steps) : null,
        m.id,
      ],
    );
  }

  async saveProject(p: Project): Promise<void> {
    await this.db.run(
      'INSERT INTO projects (id, name, created_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name',
      [p.id, p.name, p.createdAt],
    );
  }

  async deleteProject(id: string): Promise<void> {
    await this.db.transaction(async () => {
      await this.db.run('UPDATE conversations SET project_id = NULL WHERE project_id = ?', [id]);
      await this.db.run('DELETE FROM projects WHERE id = ?', [id]);
    });
  }

  async deleteAll(): Promise<void> {
    await this.db.transaction(async () => {
      await this.db.run('DELETE FROM messages');
      await this.db.run('DELETE FROM conversations');
    });
  }

  async saveItem(i: AgendaItem): Promise<void> {
    await this.db.run(
      `INSERT INTO items (id, kind, text, title, updated_at, due, done, created_at, keep) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET text = excluded.text, title = excluded.title, updated_at = excluded.updated_at,
         due = excluded.due, done = excluded.done, keep = excluded.keep`,
      [i.id, i.kind, i.text, i.title ?? null, i.updatedAt ?? null, i.due ?? null, i.done ? 1 : 0, i.createdAt, i.keep ? JSON.stringify(i.keep) : null],
    );
  }

  async saveEvent(e: AgendaEvent): Promise<void> {
    await this.db.run(
      `INSERT INTO events (id, title, start_at, end_at, all_day, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET title = excluded.title, start_at = excluded.start_at, end_at = excluded.end_at,
         all_day = excluded.all_day, notes = excluded.notes`,
      [e.id, e.title, e.start, e.end, e.allDay ? 1 : 0, e.notes ?? null, e.createdAt],
    );
  }

  async deleteEvent(id: string): Promise<void> {
    await this.db.run('DELETE FROM events WHERE id = ?', [id]);
  }

  async saveLearned(l: LearnedPhrase): Promise<void> {
    await this.db.run(
      `INSERT INTO learned (id, heard, meant, confirmed, uses, created_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET heard = excluded.heard, meant = excluded.meant, confirmed = excluded.confirmed, uses = excluded.uses`,
      [l.id, l.heard, l.meant, l.confirmed ? 1 : 0, l.uses, l.createdAt],
    );
  }

  async saveDoc(d: Doc, chunks?: DocChunk[]): Promise<void> {
    // Todo o nada: un corte a medias no deja un documento que luego se dé por leído.
    await this.db.transaction(async () => {
      await this.db.run(
        `INSERT INTO docs (id, name, active, chunks, created_at, library, source, stamp) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET name = excluded.name, active = excluded.active, chunks = excluded.chunks,
           library = excluded.library, source = excluded.source, stamp = excluded.stamp`,
        [d.id, d.name, d.active ? 1 : 0, d.chunks, d.createdAt, d.library ?? null, d.source ?? null, d.stamp ?? null],
      );
      if (!chunks) return;
      await this.db.run('DELETE FROM doc_chunks WHERE doc_id = ?', [d.id]);
      for (const c of chunks) await this.db.run('INSERT INTO doc_chunks (doc_id, pos, text, vec, page) VALUES (?, ?, ?, ?, ?)', [c.docId, c.pos, c.text, c.vec, c.page ?? null]);
    });
  }

  async chunksOf(docId: string): Promise<DocChunk[]> {
    const rows = await this.db.all<{ pos: number; text: string; vec: string; page: number | null }>('SELECT pos, text, vec, page FROM doc_chunks WHERE doc_id = ? ORDER BY pos', [docId]);
    return rows.map((r) => ({ docId, pos: r.pos, text: r.text, vec: r.vec, ...(r.page ? { page: r.page } : {}) }));
  }

  async deleteDoc(id: string): Promise<void> {
    await this.db.run('DELETE FROM doc_chunks WHERE doc_id = ?', [id]);
    await this.db.run('DELETE FROM docs WHERE id = ?', [id]);
  }

  async activeChunks(): Promise<DocChunk[]> {
    const rows = await this.db.all<{ doc_id: string; pos: number; text: string; vec: string; page: number | null }>(
      'SELECT c.* FROM doc_chunks c JOIN docs d ON d.id = c.doc_id WHERE d.active = 1',
    );
    return rows.map((r) => ({ docId: r.doc_id, pos: r.pos, text: r.text, vec: r.vec, ...(r.page ? { page: r.page } : {}) }));
  }

  async saveMoney(r: MoneyRecord): Promise<void> {
    await this.db.run('INSERT INTO finance (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data', [r.id, JSON.stringify(r)]);
  }

  async deleteMoney(id: string): Promise<void> {
    await this.db.run('DELETE FROM finance WHERE id = ?', [id]);
  }

  async saveAutomation(a: Automation): Promise<void> {
    await this.db.run('INSERT INTO automations (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data', [a.id, JSON.stringify(a)]);
  }

  async deleteAutomation(id: string): Promise<void> {
    await this.db.run('DELETE FROM automations WHERE id = ?', [id]);
  }

  async deleteLearned(id: string): Promise<void> {
    await this.db.run('DELETE FROM learned WHERE id = ?', [id]);
  }

  async saveProfile(e: ProfileEntry): Promise<void> {
    await this.db.run(
      'INSERT INTO perfil (id, texto, created_at, campo, compartir) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET texto = excluded.texto, compartir = excluded.compartir',
      [e.id, e.text, e.createdAt, e.field ?? null, e.share === false ? 0 : 1],
    );
  }

  async deleteProfile(id: string): Promise<void> {
    await this.db.run('DELETE FROM perfil WHERE id = ?', [id]);
  }

  async deleteItem(id: string): Promise<void> {
    await this.db.run('DELETE FROM items WHERE id = ?', [id]);
  }

  async search(term: string): Promise<string[]> {
    const t = term.trim();
    if (!t) return [];
    const ids = new Set<string>();
    const byTitle = await this.db.all<{ id: string; title: string }>('SELECT id, title FROM conversations');
    for (const r of byTitle) if (fold(r.title).includes(fold(t))) ids.add(r.id);
    for (const r of await this.searchMessages(t)) ids.add(r.conversation_id);
    return [...ids];
  }

  private async searchMessages(t: string): Promise<{ conversation_id: string }[]> {
    if (this.fts) {
      const q = ftsQuery(t);
      if (!q) return [];
      try {
        return await this.db.all(
          `SELECT DISTINCT m.conversation_id FROM messages_fts f JOIN messages m ON m.rid = f.rowid
           WHERE messages_fts MATCH ?`,
          [q],
        );
      } catch {
        // Consulta que FTS5 no acepta: se busca con LIKE.
      }
    }
    return this.db.all("SELECT DISTINCT conversation_id FROM messages WHERE content LIKE ? ESCAPE '\\'", [likePattern(t)]);
  }
}
