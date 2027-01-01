/**
 * P071: reparte los modelos de OpenCode (tu plan de pago «OpenCode Go» y los gratis) según la actividad del momento (Taller, chat,
 * ver fotos, documentos largos, tareas rápidas…). Puro: lo usan la pantalla «Reparto de modelos», el Taller (por fase del Método) y el
 * chat. «Automático» = equilibrado (capaz pero cuidando el costo); también «el más capaz», «el más barato» o «manual».
 * Decidido el 2026-12-31 (P071): pantalla editable; equilibrado por defecto; al faltar saldo o elegir «barato», baja al gratis equivalente.
 */
import type { AgentModelEntry } from '../local-agents';

export type CriterioReparto = 'equilibrado' | 'capaz' | 'barato' | 'manual';

export interface Actividad {
  id: string;
  label: string;
  emoji: string;
  /** Qué pide la tarea: pesa en la elección. */
  necesita: { razona?: boolean; vision?: boolean; barato?: boolean; contexto?: boolean };
  /** Una frase de para qué sirve. */
  para: string;
}

/** Las actividades de la app que eligen modelo solas. Las fases del Taller usan `FASE_A_ACTIVIDAD`. */
export const ACTIVIDADES: Actividad[] = [
  { id: 'arquitectura', label: 'Arquitectura / Plan', emoji: '🗂', necesita: { razona: true, contexto: true }, para: 'Dividir un objetivo en pasos y decidir el diseño.' },
  { id: 'desarrollo', label: 'Desarrollo general', emoji: '🧱', necesita: { razona: true }, para: 'Escribir y armar código.' },
  { id: 'refactor', label: 'Refactorización', emoji: '🔄', necesita: { razona: true, contexto: true }, para: 'Reordenar o cambiar código ya hecho.' },
  { id: 'depuracion', label: 'Depuración compleja', emoji: '🔍', necesita: { razona: true }, para: 'Encontrar errores difíciles.' },
  { id: 'investigacion', label: 'Investigar / explorar', emoji: '📚', necesita: { razona: true, barato: true }, para: 'Leer el proyecto o fuentes y resumir.' },
  { id: 'vision', label: 'Ver fotos y capturas', emoji: '🖼', necesita: { vision: true, barato: true }, para: 'Entender imágenes que adjuntas.' },
  { id: 'contexto', label: 'Documentos enormes', emoji: '📄', necesita: { contexto: true, barato: true }, para: 'Cuando cabe un libro entero en el mensaje.' },
  { id: 'rapido', label: 'Tareas simples y rápidas', emoji: '⚡', necesita: { barato: true }, para: 'Resúmenes, títulos, limpiar texto.' },
];

export const ACTIVIDAD_POR_ID = (id: string): Actividad | undefined => ACTIVIDADES.find((a) => a.id === id);

/** Las fases del Método del Taller (P109) y a qué actividad corresponde cada una (decisión 4 de P071). */
export const FASE_A_ACTIVIDAD: Record<string, string> = {
  idea: 'arquitectura',
  aclarar: 'arquitectura',
  plan: 'arquitectura',
  tareas: 'desarrollo',
  hacer: 'desarrollo',
};

/** Los modos del chat general y su actividad equivalente (sin entrada, usa «desarrollo» o «investigacion»). */
export const MODO_A_ACTIVIDAD: Record<string, string> = {
  plan: 'arquitectura',
  build: 'desarrollo',
  code: 'desarrollo',
  debug: 'depuracion',
  research: 'investigacion',
  general: 'investigacion',
};

const PROVEEDOR_PAGO = 'opencode-go';

/**
 * El reparto «equilibrado» aprobado por el usuario (P071): para cada actividad, los modelos de pago preferidos en orden (capaces pero
 * cuidando el costo) y los gratis preferidos. Se usa el primero que esté en la cuenta; si ninguno está, se calcula con `puntuar`.
 */
const CURADO: Record<string, { pago: string[]; gratis: string[] }> = {
  arquitectura: { pago: ['deepseek-v4-pro', 'glm-5.4', 'minimax-m4'], gratis: ['nemotron-3.5-super-vl-free', 'crux-alpha-free'] },
  desarrollo: { pago: ['glm-5.4', 'mimo-v2.6-pro', 'minimax-m4'], gratis: ['big-pickle', 'crux-alpha-free'] },
  refactor: { pago: ['minimax-m4', 'mimo-v2.6-pro', 'glm-5.4'], gratis: ['nemotron-3.5-super-vl-free', 'big-pickle'] },
  depuracion: { pago: ['kimi-k3.1-pro', 'deepseek-v4-pro', 'glm-5.4'], gratis: ['nemotron-3.5-super-vl-free', 'big-pickle'] },
  investigacion: { pago: ['deepseek-v4.1-flash', 'mimo-v2.6-flash', 'glm-5.3-flash'], gratis: ['crux-alpha-free', 'deepseek-v4.1-flash-free'] },
  vision: { pago: ['gpt-6-luna', 'claude-haiku-5-5', 'glm-5.3-flash'], gratis: ['crux-alpha-free', 'mimo-v2.6-flash-free'] },
  contexto: { pago: ['subq-savant-1.5', 'subq-savant-1.4'], gratis: ['crux-alpha-free', 'muse-ember-1.1-free'] },
  rapido: { pago: ['hy4-flash', 'muse-ember-1.1', 'mimo-v2.6-flash'], gratis: ['big-pickle', 'crux-alpha-free'] },
};

const DESCRIPCION_ACTIVIDAD: Record<string, string> = {
  arquitectura: 'Planificar',
  desarrollo: 'Construir y programar',
  refactor: 'Refactorizar',
  depuracion: 'Depurar',
  investigacion: 'Investigar',
  vision: 'Analizar imágenes',
  contexto: 'Leer documentos largos',
  rapido: 'Tareas rápidas',
};

/** Actividades para las que P071 recomienda un modelo por la tabla curada. */
export function usosCuradosDelModelo(modelId: string): string[] {
  const key = modelId.trim().toLowerCase().replace(/^.*\//, '').replace(/:free$/, '');
  if (!key) return [];
  return ACTIVIDADES
    .filter((a) => {
      const lista = CURADO[a.id];
      return !!lista && (lista.pago.includes(key) || lista.gratis.includes(key));
    })
    .map((a) => DESCRIPCION_ACTIVIDAD[a.id] ?? a.label);
}

const primeroDisponible = (ids: string[], models: readonly AgentModelEntry[]): AgentModelEntry | null => {
  for (const id of ids) {
    const m = models.find((x) => x.modelId === id);
    if (m) return m;
  }
  return null;
};

/** ¿Es un modelo de pago del plan Go? (los de «opencode» son gratis aunque algunos no lleven «-free».) */
export const esPago = (m: AgentModelEntry): boolean => m.providerId === PROVEEDOR_PAGO && (m.costIn ?? 0) + (m.costOut ?? 0) > 0;
export const esGratis = (m: AgentModelEntry): boolean => (m.costIn ?? 0) + (m.costOut ?? 0) === 0;

/** Peso de la cuota Go (docs/planes/smo-presupuesto-go.md): cuánto “gasta la bolsa” un modelo. */
export type BolsaGo = 'pesado' | 'amplio' | 'muy-amplio' | 'gratis';

const PESADOS = new Set(['gpt-6-luna', 'gpt-6', 'kimi-k3', 'qwen4-max', 'gemini-4-argon', 'grok-4.7', 'claude-opus', 'claude-sonnet']);
const esFlash = (id: string) => /flash|nano|lite|mini|small|hy4|ember/.test(id);

/** Clasifica un modelo por su peso en la bolsa de Go. Heurística conservadora sobre ids reales. */
export function bolsaDeModelo(m: AgentModelEntry): BolsaGo {
  if (esGratis(m)) return 'gratis';
  const id = (m.modelId || '').toLowerCase();
  if (PESADOS.has(id) || (id.startsWith('kimi-k3') && !id.startsWith('kimi-k3.1'))) return 'pesado';
  if (esFlash(id)) return 'muy-amplio';
  return 'amplio';
}

export const etiquetaBolsa: Record<BolsaGo, string> = {
  pesado: 'pesado',
  amplio: 'amplio',
  'muy-amplio': 'flash/amplio',
  gratis: 'gratis',
};

/** ¿El automático debe evitar este modelo dado el modo de presupuesto? */
export function permiteBolsa(bolsa: BolsaGo, modo: 'normal' | 'ahorro' | 'ahorro-fuerte' | 'solo-gratis'): boolean {
  if (modo === 'solo-gratis') return bolsa === 'gratis';
  if (modo === 'ahorro-fuerte') return bolsa === 'muy-amplio' || bolsa === 'gratis';
  if (modo === 'ahorro') return bolsa !== 'pesado';
  return true;
}

/** Costo mezclado (más peso a la salida, que es la cara) por millón de tokens. */
const precio = (m: AgentModelEntry): number => (m.costIn ?? 0) + (m.costOut ?? 0) * 3;

/**
 * Puntúa un modelo para una actividad. Suma por lo que la tarea pide (razonar, ver imágenes, contexto) y, según el criterio,
 * premia ser capaz (contexto grande, más caro = más potente) o ser barato. Un modelo que no cumple un requisito duro (ver
 * imágenes cuando hace falta) queda descartado (−∞).
 */
export function puntuar(m: AgentModelEntry, act: Actividad, criterio: Exclude<CriterioReparto, 'manual'>): number {
  const n = act.necesita;
  if (n.vision && !m.vision) return -Infinity;
  const ctxM = (m.context ?? 0) / 1_000_000;
  let p = 0;
  if (n.razona) p += m.thinking ? 6 : -3;
  if (n.vision && m.vision) p += 4;
  if (n.contexto) p += Math.min(ctxM, 4) * 2; // hasta 4 M suma
  // Potencia aproximada por el precio (los más caros suelen ser los más capaces), con tope.
  const potencia = Math.min(precio(m) / 4, 4);
  const baratez = 8 / (1 + precio(m)); // más alto cuanto más barato
  if (criterio === 'capaz') p += potencia * 3 + ctxM;
  else if (criterio === 'barato') p += baratez * 3;
  else {
    // Equilibrado: premia lo capaz pero descuenta el costo; las tareas «baratas» pesan más hacia el precio.
    p += potencia * 1.5 + baratez * (n.barato ? 2.5 : 1.2);
  }
  return p;
}

/** El mejor modelo (de un conjunto) para una actividad; null si ninguno sirve. */
export function mejorPara(models: readonly AgentModelEntry[], act: Actividad, criterio: Exclude<CriterioReparto, 'manual'>): AgentModelEntry | null {
  let best: AgentModelEntry | null = null;
  let bestScore = -Infinity;
  for (const m of models) {
    const s = puntuar(m, act, criterio);
    if (s > bestScore || (s === bestScore && best && precio(m) < precio(best))) {
      best = m;
      bestScore = s;
    }
  }
  return bestScore === -Infinity ? null : best;
}

/**
 * P071 (parte 2, decidido el 2026-12-31): funciones de la app que pueden usar un modelo de pago de Go «sobrante» (el de la especialidad
 * que no está en uso en ese momento). Cada una se asocia a una actividad; el modelo es siempre de pago (Go) salvo que el usuario elija
 * Claude a mano, para formar un «catastro» de cómo rinde la modalidad. `estudio` y `ubicar-foto` ya usan modelo; las demás son nuevas.
 */
export type Funcion = 'estudio' | 'ubicar-foto' | 'titulo' | 'resumen-doc' | 'describir-foto' | 'explicar-diagnostico';

export const FUNCION_A_ACTIVIDAD: Record<Funcion, string> = {
  estudio: 'arquitectura', // material largo: contexto + razonamiento
  'ubicar-foto': 'vision',
  titulo: 'rapido',
  'resumen-doc': 'contexto',
  'describir-foto': 'vision',
  'explicar-diagnostico': 'depuracion',
};

/**
 * El modelo de pago de Go para una función (o el gratis equivalente si no hay plan/saldo). A diferencia de `modeloDeActividad`, no sigue
 * el criterio general (estas funciones usan Go «como de pago» por decisión del usuario): siempre el de pago primero. Id del catálogo o null.
 */
export function modeloGoDeFuncion(models: readonly AgentModelEntry[], funcion: Funcion, modo: 'normal' | 'ahorro' | 'ahorro-fuerte' | 'solo-gratis' = 'normal'): string | null {
  const a = repartir(models, 'equilibrado', modo).find((x) => x.actividad.id === FUNCION_A_ACTIVIDAD[funcion]);
  return a?.pago?.id ?? a?.gratis?.id ?? null;
}

export interface Asignacion {
  actividad: Actividad;
  /** El de pago (plan Go) recomendado, o null si no hay plan o ninguno sirve. */
  pago: AgentModelEntry | null;
  /** El gratis equivalente (respaldo cuando falta saldo o se elige «barato»). */
  gratis: AgentModelEntry | null;
}

/**
 * El reparto completo: para cada actividad, el mejor de pago y el mejor gratis, según el criterio. En «barato» el «elegido» es el
 * gratis; en los demás, el de pago (y el gratis queda de respaldo). `manual` se resuelve con lo que el usuario guardó, fuera de aquí.
 * `modo` limita la bolsa por presupuesto Go (automático): ahorro evita pesados, ahorro fuerte solo flash/gratis, solo-gratis solo gratis.
 */
export function repartir(models: readonly AgentModelEntry[], criterio: Exclude<CriterioReparto, 'manual'>, modo: 'normal' | 'ahorro' | 'ahorro-fuerte' | 'solo-gratis' = 'normal'): Asignacion[] {
  const pagoTodo = models.filter(esPago);
  const pago = pagoTodo.filter((m) => permiteBolsa(bolsaDeModelo(m), modo));
  const gratis = models.filter(esGratis);
  return ACTIVIDADES.map((actividad) => {
    // «Equilibrado»: la tabla curada aprobada; si ninguno de sus modelos está en la cuenta, el cálculo. «Capaz»/«barato»: cálculo.
    const curado = criterio === 'equilibrado' ? CURADO[actividad.id] : undefined;
    const pagoCurado = curado ? primeroDisponible(curado.pago, pago) : null;
    // Si el curado es pesado y el presupuesto lo bloquea, caer al mejor permitido.
    return {
      actividad,
      pago: pagoCurado || mejorPara(pago, actividad, criterio) || (modo === 'normal' ? null : mejorPara(pagoTodo, actividad, criterio)),
      gratis: (curado && primeroDisponible(curado.gratis, gratis)) || mejorPara(gratis, actividad, criterio),
    };
  });
}

/** El modelo de pago Go recomendado para una actividad, aunque el criterio general sea «manual» o «barato». */
export function modeloPagoDeActividad(models: readonly AgentModelEntry[], actividadId: string): AgentModelEntry | null {
  return repartir(models, 'equilibrado').find((a) => a.actividad.id === actividadId)?.pago ?? null;
}

/**
 * El modelo que corresponde a una actividad: lo que el usuario fijó a mano (`manual`), o el calculado. Con `preferirGratis` (criterio
 * «barato» o sin saldo de pago) devuelve el gratis; si no, el de pago y, si no hay, el gratis. Devuelve el id del catálogo o null.
 * `modo` aplica el presupuesto Go al automático (manual elegido a mano se respeta).
 */
export function modeloDeActividad(
  models: readonly AgentModelEntry[],
  actividadId: string,
  criterio: CriterioReparto,
  manual: Partial<Record<string, string>>,
  preferirGratis: boolean,
  modo: 'normal' | 'ahorro' | 'ahorro-fuerte' | 'solo-gratis' = 'normal',
): string | null {
  if (criterio === 'manual') {
    const id = manual[actividadId];
    // Elegido a mano: se respeta (aunque sea pesado). Si no hay elección válida, no se inventa.
    return id && models.some((m) => m.id === id) ? id : null;
  }
  const a = repartir(models, criterio, modo).find((x) => x.actividad.id === actividadId);
  if (!a) return null;
  const quiereGratis = preferirGratis || criterio === 'barato' || modo === 'solo-gratis';
  return (quiereGratis ? a.gratis?.id ?? a.pago?.id : a.pago?.id ?? a.gratis?.id) ?? null;
}
