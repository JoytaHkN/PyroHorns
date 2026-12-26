/**
 * Informe completo de las versiones de prueba (P36): todo lo técnico que ayuda a encontrar un fallo. S9: sin conversaciones,
 * lo dictado, nombres, números ni claves. Cuando la app esté pulida se dejará más genérico.
 */
import { exitReasonLabel, type ExitInfo } from './diagnostics';

export interface FullExit extends ExitInfo {
  pssKb?: number;
  importance?: number;
}

export interface FullDiagnostics {
  device: string;
  android: string;
  abis: string;
  memory: { rssMb: number; peakMb: number; availMb: number; totalMb: number; thresholdMb: number; low: boolean };
  storageFreeMb: number;
  storageTotalMb: number;
  permissions: Record<string, boolean>;
  crashLog: string;
  /** Cuándo se guardó el rastro de ese cierre (puede ser de una versión anterior). */
  crashDate?: number;
  sessionLog: string;
  prevSessionLog: string;
  appLog: string;
  prevAppLog: string;
  exits: FullExit[];
  logcat: string;
  /** Solo si el interruptor «Incluir textos» estuvo activado. */
  texts?: string;
}

/** Lo que sabe la app (no el módulo nativo). */
export interface AppSnapshot {
  app: string;
  cpu: string;
  status: string;
  settings: Record<string, string | number | boolean>;
  counts: Record<string, number>;
  models: string[];
  /** Consumo de CPU de la última hora (resumen y un renglón por intervalo). */
  cpuUse?: string;
}

export function parseFull(json: string | null): FullDiagnostics | null {
  if (!json) return null;
  try {
    const d = JSON.parse(json) as FullDiagnostics;
    return d && typeof d === 'object' && Array.isArray(d.exits) ? d : null;
  } catch {
    return null;
  }
}

const pad = (n: number) => String(n).padStart(2, '0');
export const stamp = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
/** Nombre de archivo para guardar un informe. */
export const reportFileName = (d: Date) => `informe-${stamp(d).replace(' ', '_').replace(/:/g, '')}.txt`;

/** Importancia del proceso al cerrarse, según Android. */
function where(importance: number | undefined): string {
  if (importance === undefined) return '';
  if (importance <= 100) return 'en primer plano';
  if (importance <= 200) return 'visible';
  return 'en segundo plano';
}

const pairs = (record: Record<string, string | number | boolean>) =>
  Object.entries(record)
    .map(([k, v]) => `${k}=${typeof v === 'boolean' ? (v ? 'sí' : 'no') : v}`)
    .join(' · ');

const section = (title: string, body: string) => ['', `== ${title} ==`, body.trim() || '(vacío)'];

export function formatFullReport(d: FullDiagnostics, app: AppSnapshot, at: Date): string {
  const m = d.memory;
  const exits = d.exits.map((e) => {
    const head = [
      stamp(new Date(e.timestamp)),
      exitReasonLabel(e.reason),
      e.description ? `«${e.description}»` : '',
      `estado ${e.status}`,
      `RAM ${Math.round(e.rssKb / 1024)} MB`,
      e.pssKb ? `PSS ${Math.round(e.pssKb / 1024)} MB` : '',
      where(e.importance),
    ]
      .filter(Boolean)
      .join(' · ');
    return e.trace?.trim() ? `${head}\n${e.trace.trim()}` : head;
  });
  return [
    `PyroHorns · informe completo · ${stamp(at)}`,
    d.texts?.trim()
      ? 'Incluye lo dictado, mensajes y respuestas porque activaste «Incluir textos». Revísalo antes de compartirlo.'
      : 'Sin conversaciones ni contactos. Revísalo antes de compartirlo: el registro de Android puede traer avisos del sistema.',
    ...section('App y equipo', [app.app, `${d.device} · Android ${d.android} · ${d.abis}`, app.cpu, app.status].join('\n')),
    ...(app.cpuUse ? section('Consumo de CPU y calor (última hora, más reciente arriba)', app.cpuUse) : []),
    ...section(
      'Memoria y almacenamiento',
      `Proceso ${m.rssMb} MB (pico ${m.peakMb}) · libre ${m.availMb} de ${m.totalMb} MB · umbral de cierre ${m.thresholdMb} MB · ${m.low ? 'MEMORIA BAJA' : 'sin aviso'}\nAlmacenamiento libre ${d.storageFreeMb} de ${d.storageTotalMb} MB`,
    ),
    ...section('Ajustes', pairs(app.settings)),
    ...section('Datos (solo cantidades)', pairs(app.counts)),
    ...section('Modelos disponibles', app.models.join('\n')),
    ...section('Permisos', pairs(d.permissions)),
    ...section('Cierres que registró Android', exits.join('\n')),
    ...section(d.crashDate ? `Rastro del último cierre inesperado (guardado el ${stamp(new Date(d.crashDate))})` : 'Rastro del último cierre inesperado', d.crashLog),
    ...section('Motor: esta sesión', d.sessionLog),
    ...section('Motor: sesión anterior', d.prevSessionLog),
    ...section('App: eventos de esta sesión', d.appLog),
    ...section('App: eventos de la sesión anterior', d.prevAppLog),
    ...section('Registro de Android (avisos y errores de la app)', d.logcat),
    ...(d.texts?.trim() ? section('Textos (interruptor «Incluir textos»)', d.texts) : []),
  ].join('\n');
}
