import type { MoneyRecord } from '@/lib/finanzas';
import type { ModeId } from '@/data/agents';
import type { Automation } from '@/lib/automations';
import type { Doc, DocChunk } from '@/lib/documents';
import type { ToolPermission } from '@/lib/tools';
import type { ProcessStep } from '@/lib/process-steps';

/** «interrupted»: la app se cerró mientras respondía. */
export type MessageStatus = 'thinking' | 'streaming' | 'done' | 'stopped' | 'interrupted' | 'error';

/** Métricas de una respuesta (las rellena el motor; en F1.1 son simuladas). */
export interface Usage {
  promptTokens: number;
  completionTokens: number;
  /** Milisegundos hasta el primer token de respuesta. */
  ttftMs: number;
  tokPerSec: number;
  /** Milisegundos desde que se envió hasta que terminó (incluye la carga del modelo si la hubo). */
  totalMs?: number;
}

/** Llamada a herramienta emitida por el modelo (el bucle de herramientas llega en F3). */
export interface ToolCall {
  id: string;
  name: string;
  /** Argumentos en JSON tal como los emitió el modelo. */
  args: string;
  /** Asistente: estado de la acción. */
  status?: 'pending' | 'choose' | 'done' | 'error' | 'undone' | 'dismissed';
  /** Asistente, con `choose`: nombres entre los que el usuario toca uno. */
  choices?: string[];
  /** Asistente: qué pasó, para mostrarlo. */
  result?: string;
  /** Asistente: id de lo creado, para poder deshacerlo. */
  ref?: string;
}

/** Un punto de una nota en forma de lista con casillas. */
export interface CheckItem {
  id: string;
  text: string;
  done: boolean;
}

/** Lo de las notas al estilo Open Keep: color, fijada, archivada, papelera, etiquetas, lista con casillas, recordatorio y orden propio. */
export interface KeepMeta {
  /** Un color de la paleta (`KEEP_COLORS`); sin valor, sin color. */
  color?: string;
  pinned?: boolean;
  archived?: boolean;
  /** Cuándo pasó a la papelera (milisegundos); a los 7 días se borra sola. */
  trashed?: number;
  labels?: string[];
  /** Si está, la nota es una lista con casillas (el texto guarda la misma lista en Markdown). */
  list?: CheckItem[];
  /** Cuándo avisar (milisegundos). */
  remind?: number;
  /** Lugar en el orden propio: menor, más arriba. */
  order?: number;
}

/** Nota o tarea del asistente; se guarda en la base cifrada. */
export interface AgendaItem {
  id: string;
  kind: 'note' | 'task';
  text: string;
  /** Título de la nota (F28-1); sin él se usa la primera línea. */
  title?: string;
  due?: number;
  done?: boolean;
  createdAt: number;
  /** Última vez que se editó (F28-1). */
  updatedAt?: number;
  keep?: KeepMeta;
}

/** Evento de la agenda propia (F28-2); se guarda en la base cifrada. */
export interface AgendaEvent {
  id: string;
  title: string;
  start: number;
  end: number;
  allDay?: boolean;
  notes?: string;
  createdAt: number;
}

/** Página que se usó en una búsqueda. */
export interface WebSource {
  title: string;
  url: string;
}

/** Internet en un mensaje: en el del usuario, lo que se encontró para el modelo; en la respuesta, las fuentes. */
export interface WebInfo {
  /** Solo usuario: resultados que se anteponen a la pregunta. Ausente si la búsqueda aún no se hizo o falló. */
  context?: string;
  /** Solo usuario: «léeme la página»: la fuente de la respuesta anterior que se abre, sin buscar. */
  page?: WebSource;
  /** Solo usuario: «investiga X» (fase 4d): además de los resultados se leen las tres primeras páginas y se pide un informe con citas. */
  deep?: boolean;
  /** Solo IA: lo que se envió al buscador, y a cuál (sin él, DuckDuckGo). */
  query?: string;
  via?: string;
  /** Solo IA: páginas consultadas. */
  sources?: WebSource[];
  /** Solo IA: nombre de la vía de búsqueda que dio la respuesta (P53); sin él, DuckDuckGo. */
  engine?: string;
}

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  status?: MessageStatus;
  /** Solo IA: milisegundos hasta el primer token de respuesta ("Pensó N s"). */
  thinkMs?: number;
  /** Solo IA: razonamiento del modelo. Se muestra plegado y nunca se reenvía en el historial. */
  thinking?: string;
  /** Solo IA: modelo que generó este mensaje. */
  modelId?: string;
  usage?: Usage;
  /** Solo IA: bitácora de proceso (pasos reales del motor). */
  steps?: ProcessStep[];
  toolCalls?: ToolCall[];
  /** Solo IA: valoración del usuario. Se guarda solo en el dispositivo. */
  feedback?: 'up' | 'down' | null;
  /** Presente en el mensaje del usuario si pidió buscar en internet, y en la respuesta que usó la búsqueda. */
  web?: WebInfo;
  /** Solo usuario: instrucciones del asistente que acompañan a este mensaje (si pide anotar, agendar, etc.). */
  assist?: string;
  /** Solo usuario, por dictado: lo que oyó la voz, si la corrección cambió la frase («Oí: …»). */
  heard?: string;
}

/** Agente con el que se creó o continuó la conversación. */
export interface AgentSnapshot {
  mode: ModeId;
  /** Herramientas y permiso (S1); sin valor = apagadas. */
  tools?: ToolPermission;
  /** Solo en una tarea programada: las únicas herramientas que puede usar (S2). No se guarda. */
  allow?: string[];
  /** Interruptor "Profundo": razonamiento y más contexto. */
  deep: boolean;
  modelId: string;
}

export interface Conversation {
  id: string;
  title: string;
  projectId: string | null;
  createdAt: number;
  updatedAt: number;
  agent: AgentSnapshot;
  messages: Message[];
  /** Resúmenes de lo que ya no cabe en el contexto. */
  summaries?: Summary[];
}

export interface Project {
  id: string;
  name: string;
  createdAt: number;
}

/** Dato que el usuario guarda sobre sí mismo para el asistente (P55-A): cifrado en el teléfono, editable y borrable. */
export interface ProfileEntry {
  id: string;
  text: string;
  createdAt: number;
  /** Campo del formulario (nombre, ciudad, foto…); sin campo, es una nota libre. */
  field?: string;
  /** Solo notas libres: `false` si el usuario no quiere que el asistente la use. Sin valor, se usa. */
  share?: boolean;
}

/**
 * P96 (A2): forma de decir aprendida. `heard` no se entendió; justo después el usuario lo dijo como `meant` y sí se entendió.
 * Cifrado en el teléfono (SQLCipher). Hasta que el usuario lo confirma la primera vez («¿Querías decir…?»), solo se pregunta.
 */
/** Resumen de los mensajes anteriores a `upTo` (id del primero que no cubre). */
export interface Summary {
  upTo: string;
  text: string;
}

export interface LearnedPhrase {
  id: string;
  heard: string;
  meant: string;
  confirmed: boolean;
  uses: number;
  createdAt: number;
}

export interface ChatData {
  conversations: Conversation[];
  projects: Project[];
  learned?: LearnedPhrase[];
  items?: AgendaItem[];
  events?: AgendaEvent[];
  profile?: ProfileEntry[];
  docs?: Doc[];
  automations?: Automation[];
  money?: MoneyRecord[];
  /** Solo el visor web: en Android los fragmentos viven en su tabla y se leen al preguntar. */
  docChunks?: DocChunk[];
}
