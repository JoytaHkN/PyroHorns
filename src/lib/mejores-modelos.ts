/**
 * El mejor modelo GGUF de cada área según el equipo (P036, pedido del 2026-12-30): «deja por defecto la utilización de los mejores
 * modelos de cada área, los mejores según las especificaciones del dispositivo».
 *
 * Cada área tiene su lista del mejor al más ligero. Se usa el primero que quepa en la RAM del equipo (texto: «cómodo» o «justo»;
 * ver o crear imágenes, que suman su complemento y ya cerraron la app, solo «cómodo») y, para usarlo, que esté descargado. Elegir
 * un modelo a mano sigue mandando. Si no se conoce la RAM (escritorio, pruebas), todo queda como antes: el primero de la lista.
 */
import { LOCAL_MODELS, estimateRamGiB, modelById, type LocalModel } from '@/data/models';
import { ramFit } from '@/lib/hf';

export type AreaId = 'conversar' | 'programar' | 'ciber' | 'ver' | 'dibujar' | 'complementos';

export interface Area {
  id: AreaId;
  etiqueta: string;
  emoji: string;
  /** Del mejor al más ligero. Vacía: el área no elige modelo (complementos). */
  candidatos: string[];
  /** Hasta dónde se acepta: `justo` (texto) o solo `comodo` (imágenes). */
  margen: 'comodo' | 'justo';
  /** Se mide con el complemento de visión y lo que ocupa procesar una imagen. */
  vision?: boolean;
  /** Los modelos de texto que se muestran en esta pestaña (sin su «-libre»); los demás de texto van a Conversar. */
  propios?: string[];
  nota?: string;
}

export const AREAS: Area[] = [
  { id: 'conversar', etiqueta: 'Conversar', emoji: '💬', candidatos: ['lfm3-1.7b', 'qwen3-1.7b'], margen: 'justo', propios: ['lfm3-1.7b'] },
  // El de Programación lo eligió el usuario el 2026-12-08 tras medirlos como agente (7 de 8).
  { id: 'programar', etiqueta: 'Programación', emoji: '⌨️', candidatos: ['qwen3-1.7b-libre', 'qwen3-1.7b', 'lfm3-1.7b'], margen: 'justo', propios: ['qwen3-1.7b', 'nemotron-nano-4b'] },
  { id: 'ciber', etiqueta: 'Ciberseguridad', emoji: '🛡️', candidatos: ['cybersecqwen-4b', 'qwen3-1.7b'], margen: 'justo', propios: ['cybersecqwen-4b'] },
  {
    id: 'ver',
    etiqueta: 'Ver imágenes',
    emoji: '👁️',
    candidatos: ['qwen3-vl-4b-q6', 'qwen3-vl-4b-q4', 'qwen3-vl-4b-oficial', 'minicpm-v-1b-q5', 'minicpm-v-1b', 'minicpm-v-1b-oficial'],
    margen: 'comodo',
    vision: true,
    nota: 'Miran las fotos que adjuntas; el chat sigue con su modelo. Cada uno necesita su complemento de visión (mmproj).',
  },
  {
    id: 'dibujar',
    etiqueta: 'Crear imágenes',
    emoji: '🎨',
    candidatos: ['dreamshaper8-lcm', 'realistic-vision6', 'animemix-lcm', 'sdxs-512'],
    margen: 'comodo',
    nota: 'Crean una imagen a partir de una descripción («@dibuja…»). Tardan minutos y calientan el teléfono.',
  },
  { id: 'complementos', etiqueta: 'Complementos', emoji: '🧩', candidatos: [], margen: 'justo', nota: 'Ayudantes de otros modelos; no conversan ni generan imágenes.' },
];

export const areaPorId = (id: AreaId): Area => AREAS.find((a) => a.id === id) ?? AREAS[0]!;

/** Lo que se sabe del equipo: su RAM total y qué modelos tiene descargados. */
export interface Equipo {
  ramGiB: number | null;
  instalado: (id: string) => boolean;
}

// Sin medir (pruebas, escritorio): RAM desconocida y todo «instalado», así se elige como antes, el primero de la lista.
let equipo: Equipo = { ramGiB: null, instalado: () => true };

export function fijarEquipo(e: Partial<Equipo>): void {
  equipo = { ...equipo, ...e };
}

export const equipoActual = (): Equipo => equipo;

const existe = (id: string) => LOCAL_MODELS.some((m) => m.id === id);

/** Cómo le queda un modelo al equipo en esa área. */
export function holgura(m: LocalModel, area: Area, ramGiB: number | null) {
  return ramFit(estimateRamGiB(m, m.defaultCtx, !!area.vision), ramGiB);
}

/** ¿Cabe en el equipo con el margen del área? Con la RAM sin medir, sí. */
export function cabe(m: LocalModel, area: Area, ramGiB: number | null): boolean {
  const { level } = holgura(m, area, ramGiB);
  return level === 'desconocido' || level === 'comodo' || (level === 'justo' && area.margen === 'justo');
}

const ligero = (ids: string[]) => [...ids].sort((a, b) => modelById(a).bytes - modelById(b).bytes)[0];

/** El mejor de la lista que cabe en el equipo, esté o no descargado (el que se recomienda bajar). */
export function recomendado(area: Area, ramGiB: number | null = equipo.ramGiB, candidatos: string[] = area.candidatos): string | undefined {
  const ids = candidatos.filter(existe);
  return ids.find((id) => cabe(modelById(id), area, ramGiB)) ?? ligero(ids);
}

/**
 * El que se usa: el mejor que cabe y está descargado; si ninguno que quepa está, el más ligero de los descargados; si no hay
 * ninguno descargado, el recomendado (el chat avisa que falta y cómo bajarlo, como siempre).
 */
export function mejorDisponible(area: Area, e: Equipo = equipo, candidatos: string[] = area.candidatos): string | undefined {
  const ids = candidatos.filter(existe);
  const bajados = ids.filter((id) => e.instalado(id));
  return bajados.find((id) => cabe(modelById(id), area, e.ramGiB)) ?? ligero(bajados) ?? recomendado(area, e.ramGiB, ids);
}

/**
 * Ordena modelos del área: primero los que caben, en el orden de la lista (los que no están en ella, después); luego los que no
 * caben, del más liviano al más pesado. No cambia el arreglo recibido.
 */
export function ordenarPorEquipo<M extends LocalModel>(area: Area, models: readonly M[], ramGiB: number | null = equipo.ramGiB): M[] {
  const puesto = (m: M) => {
    const i = area.candidatos.indexOf(m.id);
    return i < 0 ? area.candidatos.length : i;
  };
  const cmp = (a: M, b: M) => {
    const ca = cabe(a, area, ramGiB);
    const cb = cabe(b, area, ramGiB);
    if (ca !== cb) return ca ? -1 : 1;
    return ca ? puesto(a) - puesto(b) : a.bytes - b.bytes;
  };
  return models.map((m, i) => ({ m, i })).sort((a, b) => cmp(a.m, b.m) || a.i - b.i).map((x) => x.m);
}

/** A qué área (pestaña del catálogo) pertenece un modelo. Los de la nube y los de agentes no son GGUF: null. */
export function areaDe(m: LocalModel, esDeImagenes: (m: LocalModel) => boolean): AreaId | null {
  if (m.cloud || m.localAgent) return null;
  if (m.kind === 'aux') return 'complementos';
  if (m.kind === 'imagegen') return 'dibujar';
  if (esDeImagenes(m)) return 'ver';
  const base = m.id.replace(/-libre$/, '');
  for (const a of AREAS) if (a.propios?.includes(base)) return a.id;
  if (/cyber|pentest|redteam/i.test(`${m.id} ${m.file}`)) return 'ciber';
  if (/coder|codestral|devstral/i.test(`${m.id} ${m.file}`)) return 'programar';
  return 'conversar';
}
