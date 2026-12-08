/** v1 etapa 5: tareas programadas. Puro: qué guarda cada una y qué herramientas puede usar (S2). */
export type AutomationTool = 'archivos' | 'notas' | 'agenda' | 'ejecutar';

export interface Automation {
  id: string;
  name: string;
  prompt: string;
  hour: number;
  minute: number;
  /** Solo de lunes a viernes. */
  weekdays: boolean;
  /** Buscar en internet antes de responder. */
  web: boolean;
  tools: AutomationTool[];
  enabled: boolean;
  createdAt: number;
}

export const AUTOMATION_TOOLS: { id: AutomationTool; label: string; requests: string[] }[] = [
  { id: 'archivos', label: 'Leer y escribir archivos', requests: ['listar', 'leer', 'escribir'] },
  { id: 'notas', label: 'Tus notas', requests: ['notas'] },
  { id: 'agenda', label: 'Tu agenda', requests: ['agenda'] },
  { id: 'ejecutar', label: 'Ejecutar en Linux', requests: ['ejecutar'] },
];

/** Las herramientas concretas que el modelo puede usar en esa tarea. */
export const allowedRequests = (tools: AutomationTool[]) => AUTOMATION_TOOLS.filter((t) => tools.includes(t.id)).flatMap((t) => t.requests);

/** «7:30», «07.30», «0730» o «7» → hora y minuto; null si no es una hora. */
export function parseTime(text: string): { hour: number; minute: number } | null {
  const m = text.trim().match(/^(\d{1,2})(?:[:.h ]?(\d{2}))?$/);
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = Number(m[2] ?? 0);
  return hour < 24 && minute < 60 ? { hour, minute } : null;
}

export const timeLabel = (a: Pick<Automation, 'hour' | 'minute' | 'weekdays'>) =>
  `${a.hour}:${String(a.minute).padStart(2, '0')} · ${a.weekdays ? 'lunes a viernes' : 'todos los días'}`;
