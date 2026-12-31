/**
 * P061 (D): quién estudia contigo en cada cuaderno o asignatura. «Automático» = OpenCode (con la suscripción del usuario), luego
 * Claude Code y al final el modelo del chat (el teléfono, el PC o el que esté elegido). También se puede elegir uno concreto.
 * Puro (sin react-native) para poder probarlo; lo que mira Debian y el almacén está en `estudio-run.ts`.
 */
import type { WheelOption } from './model-wheel';

/** Valor por defecto: la cadena OpenCode → Claude Code → modelo del chat. */
export const ESTUDIO_AUTO = 'auto';
/** El modelo elegido en el selector del chat (teléfono, PC o nube). */
export const ESTUDIO_CHAT = 'chat';
/** Claude Code con el modelo de su plan. */
export const CLAUDE_PLAN = 'claude-code:plan';

/** Cuánto material lee cada modelo de una vez: un agente o una nube aguantan mucho más que el teléfono (4 500 letras). */
export const CONTEXTO_AGENTE = 60_000;
export const CONTEXTO_TELEFONO = 4_500;

const FREE = /(^|-)free$|^big-pickle$/i;

/** Lo mínimo de un modelo de OpenCode que se necesita aquí (es `AgentModelEntry`). */
export interface ModeloOpenCode {
  id: string;
  name: string;
  providerId?: string | undefined;
  modelId?: string | undefined;
}

export interface Disponibles {
  /** Los modelos que ofreció OpenCode (los «recordados»). */
  openCode: readonly ModeloOpenCode[];
  /** ¿Está instalado OpenCode en Debian? */
  openCodeInstalado: boolean;
  /** ¿Está instalado Claude Code? */
  claudeInstalado: boolean;
  /** Últimos modelos usados en el chat (el más reciente primero): si uno es de OpenCode, se prefiere ese. */
  recientes: readonly string[];
}

/**
 * El modelo de OpenCode para estudiar: el último que usaste en el chat; si no, uno de tu plan OpenCode Go; si no, uno de pago de Zen; si no,
 * uno gratis de Zen; si no, cualquiera.
 */
export function mejorOpenCode(models: readonly ModeloOpenCode[], recientes: readonly string[]): ModeloOpenCode | null {
  const usable = models.filter((m) => m.providerId && m.modelId);
  if (!usable.length) return null;
  for (const id of recientes) {
    const hit = usable.find((m) => m.id === id);
    if (hit) return hit;
  }
  // P069: la suscripción OpenCode Go (con la llave de opencode.ai) va primero; de ella, uno de los grandes («pro» o «max») si hay.
  const go = usable.filter((m) => m.providerId === 'opencode-go' && !FREE.test(m.modelId!));
  const goGrande = go.find((m) => /(^|-)(pro|max)(-|$)/i.test(m.modelId!));
  if (goGrande ?? go[0]) return (goGrande ?? go[0])!;
  const zen = usable.filter((m) => m.providerId === 'opencode');
  return zen.find((m) => !FREE.test(m.modelId!)) ?? zen[0] ?? usable[0]!;
}

/** Los modelos a probar, en orden. `ESTUDIO_CHAT` significa «el del chat». Uno elegido a mano va solo (sin relevo). */
/**
 * La cadena de modelos a probar. `repartoOcId` (P071, parte 2): en «Automático», el modelo de OpenCode que manda el Reparto para esta
 * función (de pago de Go por especialidad); si no se pasa o no está en la cuenta, el de siempre (`mejorOpenCode`). Un modelo elegido a
 * mano (pref ≠ Automático) manda sobre todo.
 */
export function cadenaEstudio(pref: string | undefined, d: Disponibles, repartoOcId?: string): string[] {
  if (pref && pref !== ESTUDIO_AUTO) return [pref];
  const out: string[] = [];
  if (d.openCodeInstalado) {
    const delReparto = repartoOcId && d.openCode.some((m) => m.id === repartoOcId) ? repartoOcId : null;
    const oc = delReparto ?? mejorOpenCode(d.openCode, d.recientes)?.id ?? null;
    if (oc) out.push(oc);
  }
  if (d.claudeInstalado) out.push(CLAUDE_PLAN);
  out.push(ESTUDIO_CHAT);
  return out;
}

/** ¿Es un agente o una nube (contexto grande)? Por su id: así no hace falta cargar el catálogo de modelos. */
export const esAgente = (id: string): boolean => /^(opencode-local:|claude-code:|agy-local:)/.test(id);

/** Las opciones de la rueda «Modelo para estudiar». */
export function opcionesEstudio(d: Disponibles, chat: { nombre: string }): WheelOption[] {
  const oc = d.openCodeInstalado ? mejorOpenCode(d.openCode, d.recientes) : null;
  const auto = [oc ? `OpenCode (${oc.name})` : null, d.claudeInstalado ? 'Claude Code' : null, chat.nombre].filter(Boolean).join(' → ');
  const out: WheelOption[] = [
    { id: ESTUDIO_AUTO, label: '✨ Automático', hint: auto },
    { id: ESTUDIO_CHAT, label: `💬 El del chat · ${chat.nombre}`, hint: 'El que esté elegido en el selector del chat (teléfono, PC o nube)' },
  ];
  if (d.claudeInstalado) {
    out.push(
      { id: CLAUDE_PLAN, label: '✳ Claude Code · el de tu plan', hint: 'Tu suscripción de Claude' },
      { id: 'claude-code:sonnet', label: '✳ Claude Code · Sonnet', hint: 'Tu suscripción de Claude' },
      { id: 'claude-code:opus', label: '✳ Claude Code · Opus', hint: 'Tu suscripción de Claude' },
    );
  }
  if (d.openCodeInstalado) {
    const zenPago = (m: ModeloOpenCode) => (m.providerId === 'opencode' && !FREE.test(m.modelId ?? '') ? 0 : m.providerId === 'opencode' ? 1 : 2);
    for (const m of [...d.openCode].filter((x) => x.providerId && x.modelId).sort((a, b) => zenPago(a) - zenPago(b))) {
      out.push({ id: m.id, label: `⬡ ${m.name}`, hint: FREE.test(m.modelId ?? '') ? 'OpenCode · gratis' : 'OpenCode · tu suscripción' });
    }
  }
  return out;
}

/** El nombre corto de lo elegido, para la ficha del cuaderno. */
export function etiquetaEstudio(pref: string | undefined, opciones: readonly WheelOption[]): string {
  const id = pref ?? ESTUDIO_AUTO;
  const hit = opciones.find((o) => o.id === id);
  if (hit) return hit.label.replace(/^\S+\s/, '');
  return id === ESTUDIO_AUTO ? 'Automático' : id;
}
