/** Cuentas de la rueda de modelos (R6 y R7), sin React, para poder probarlas. */

export interface WheelOption {
  id: string;
  label: string;
  description?: string | undefined;
  hint?: string | undefined;
}

/** Una opción que además sabe a qué grupo (proveedor) pertenece, para el desplegable por grupos (P072, decisión B). */
export interface GroupOption extends WheelOption {
  /** Nombre visible del grupo (p. ej. «OpenCode Go»). */
  group?: string | undefined;
  /** Clave del grupo para ordenar; `opencode-go` va primero. */
  groupKey?: string | undefined;
}

export interface ModelGroup {
  key: string;
  name: string;
  /** El plan de pago (OpenCode Go) se marca con ⭐ y va primero. */
  star: boolean;
  options: GroupOption[];
}

/** Umbral de P072 (decisión B): con 8 modelos o menos se usa la rueda; con más, el desplegable por grupos. */
export const WHEEL_MAX = 8;

/** Agrupa los modelos por proveedor conservando el orden de llegada; «OpenCode Go» (el plan de pago) queda primero y con ⭐. */
export function groupModels(options: readonly GroupOption[]): ModelGroup[] {
  const map = new Map<string, ModelGroup>();
  for (const o of options) {
    const key = o.groupKey ?? o.group ?? '·';
    let g = map.get(key);
    if (!g) {
      g = { key, name: o.group ?? 'Modelos', star: key === 'opencode-go', options: [] };
      map.set(key, g);
    }
    g.options.push(o);
  }
  return [...map.values()].sort((a, b) => Number(b.key === 'opencode-go') - Number(a.key === 'opencode-go'));
}

/** La clave del grupo que trae el modelo elegido (para abrirlo al entrar); si no, la del primero. */
export function defaultOpenGroup(groups: readonly ModelGroup[], value: string | null): string | null {
  const withValue = groups.find((g) => g.options.some((o) => o.id === value));
  return (withValue ?? groups[0])?.key ?? null;
}

/** Filtra por texto en el nombre, la pista o el id (para el buscador del desplegable). */
export function filterOptions(options: readonly GroupOption[], query: string): GroupOption[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...options];
  return options.filter((o) => `${o.label} ${o.description ?? ''} ${o.hint ?? ''} ${o.id}`.toLowerCase().includes(q));
}

/** Alto de cada fila: nombre (14) y pista (11) con su interlineado, más aire; crece con el tamaño de letra para no cortar. */
export function wheelItemHeight(uiFontScale: number, systemFontScale: number): number {
  return Math.max(44, Math.round(46 * uiFontScale * systemFontScale));
}

/** La fila que queda en la franja del centro tras desplazar `y` puntos (con relleno de media rueda arriba y abajo). */
export function wheelIndexAt(y: number, itemHeight: number, count: number): number {
  if (count <= 0) return -1;
  return Math.max(0, Math.min(count - 1, Math.round(y / itemHeight)));
}

/** El paso de las flechas: sin elección, ▼ va al primero y ▲ al último; nunca se sale de la lista. */
export function wheelStep(options: readonly WheelOption[], value: string | null, delta: number): WheelOption | undefined {
  if (!options.length) return undefined;
  const at = options.findIndex((o) => o.id === value);
  const next = at < 0 ? (delta > 0 ? 0 : options.length - 1) : at + delta;
  return options[Math.max(0, Math.min(options.length - 1, next))];
}
