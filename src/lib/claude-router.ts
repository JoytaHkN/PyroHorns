/**
 * Enrutamiento automático de Claude en el chat normal (pedido del usuario, 2026-12-16): por defecto se usa «Claude ·
 * automático»; decide sola si conviene Haiku (investigar/resumir, rápido y barato), Sonnet (lo normal, programar) u Opus
 * (lo pesado: arquitectura, refactor grande, depuración difícil). Sin llamada de red extra antes de responder (eso
 * duplicaría la espera de cada mensaje): se decide con señales del propio texto. Quien quiera un nivel fijo puede
 * seguir eligiendo Haiku/Sonnet/Opus a mano en el selector, como antes.
 */
export type ClaudeTier = 'haiku' | 'sonnet' | 'opus';

/** Apodo que usa el catálogo (cloud-catalog.ts) para la entrada «automático»; nunca se envía tal cual a la API. */
export const CLAUDE_AUTO_API_MODEL = 'auto';

const HEAVY = /(arquitectura|refactoriza(?:r)? (?:todo|el proyecto|toda la base)|redise[nñ]a|migra (?:todo|el proyecto)|muy complej[oa]|de punta a punta|sistema completo|revisa toda la base|depura(?:r)? un bug dif[ií]cil|análisis profundo|analiza a fondo)/i;
const CODE = /```|\bfunction\b|\bconst \w+\s*=|\bclass \w+|\bdef \b|\bimport \b|\.tsx?\b|\.py\b|\.java\b|\.kt\b|\berror:|stack ?trace|\bexcepci[oó]n\b|\bbug\b|arregla (?:el|este|un) (?:error|bug)|programa|escribe (?:el|un) c[oó]digo/i;
const RESEARCH = /^(busca|investiga|resume|res[uú]men|explica brevemente|qu[eé] es|cu[aá]ndo|cu[aá]nto|dime sobre|averigua|cu[aá]l es)/i;

/** Clasifica el pedido en un nivel de Claude. Puro, para poder probarlo sin red. */
export function classifyClaudeTask(text: string): ClaudeTier {
  if (HEAVY.test(text) || text.length > 4000) return 'opus';
  if (CODE.test(text)) return 'sonnet';
  if (RESEARCH.test(text.trim()) && text.length < 400) return 'haiku';
  return 'sonnet';
}

export const claudeModelIdFor = (tier: ClaudeTier): string => `anthropic:claude-${tier}-5-5`;
const claudeApiModelFor = (tier: ClaudeTier): string => `claude-${tier}-5-5`;

/** Si `apiModel` es «automático» (solo para Anthropic), lo cambia por el nivel que corresponda a `text`; si no, lo deja igual. */
export function resolveCloudApiModel(provider: string, apiModel: string, text: string): string {
  if (provider !== 'anthropic' || apiModel !== CLAUDE_AUTO_API_MODEL) return apiModel;
  return claudeApiModelFor(classifyClaudeTask(text));
}
