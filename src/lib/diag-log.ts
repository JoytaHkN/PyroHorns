/**
 * Eventos técnicos para el Diagnóstico de las versiones de prueba (P36). S9: solo etapas, tiempos, tamaños e identificadores;
 * nunca textos de conversaciones, lo dictado, nombres, números ni claves.
 */
export type DiagData = Record<string, string | number | boolean | null | undefined>;

const MAX_RECENT = 400;
const recent: string[] = [];
let sink: ((line: string) => void) | null = null;

/** El módulo nativo guarda cada línea (con su hora) en un archivo que sobrevive a un cierre. */
export const setDiagSink = (fn: ((line: string) => void) | null) => {
  sink = fn;
};

export function formatEvent(area: string, event: string, data: DiagData = {}): string {
  const fields = Object.entries(data)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${k}=${typeof v === 'string' ? v.replace(/\s+/g, '_').slice(0, 60) : typeof v === 'number' ? Math.round(v * 100) / 100 : v}`);
  return [area, event, ...fields].join(' ');
}

export function diag(area: string, event: string, data?: DiagData): void {
  const line = formatEvent(area, event, data);
  recent.push(line);
  if (recent.length > MAX_RECENT) recent.shift();
  try {
    sink?.(line);
  } catch {
    // el diagnóstico nunca debe romper la app
  }
}

export const recentEvents = () => recent.slice();

/**
 * Textos (solo con el interruptor «Incluir textos» del Diagnóstico, apagado por defecto): para ver qué se oyó, qué se envió y
 * qué respondió el modelo. Nunca la lista de contactos ni los resultados de las acciones (llevan números).
 */
export type TextKind = 'oido' | 'corregido' | 'enviado' | 'respuesta' | 'razonamiento';
const MAX_TEXT = 2000;
let textSink: ((line: string) => void) | null = null;
let textsOn: () => boolean = () => false;

export const setDiagTextSink = (fn: ((line: string) => void) | null, enabled: () => boolean) => {
  textSink = fn;
  textsOn = enabled;
};

export function diagText(kind: TextKind, text: string | undefined): void {
  if (!text?.trim() || !textsOn()) return;
  try {
    textSink?.(`${kind}: ${text.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT)}`);
  } catch {
    // el diagnóstico nunca debe romper la app
  }
}
