/**
 * Niveles del orquestador (P036 B, aprobado en P038): el chat sube de nivel solo cuando el de abajo no tiene un modelo que sirva para
 * el pedido. 1 · modelos propios (GGUF del teléfono o del PC); 2 · OpenRouter gratis; 3 · OpenCode Zen gratis; 4 · otros gratis con
 * límite (Pollinations); 5 · de pago o de costo desconocido, siempre con autorización. Puro: lo usan el enrutador y la tarjeta.
 */
import type { CatalogModel } from './types';

export type Nivel = 1 | 2 | 3 | 4 | 5;

export const NIVELES: { nivel: Nivel; icono: string; titulo: string; detalle: string; proveedor?: string }[] = [
  { nivel: 1, icono: '📱', titulo: 'Modelos propios', detalle: 'GGUF del teléfono o de tu PC. Gratis y privado.' },
  { nivel: 2, icono: '🆓', titulo: 'OpenRouter gratis', detalle: 'Modelos «:free» (50 al día con cuenta gratis).', proveedor: 'openrouter' },
  { nivel: 3, icono: '🧰', titulo: 'OpenCode Zen gratis', detalle: 'Modelos «-free» con cuenta de OpenCode.', proveedor: 'opencode' },
  { nivel: 4, icono: '🌐', titulo: 'Otros gratis con límite', detalle: 'Pollinations sin clave, poco contexto.' },
  { nivel: 5, icono: '💳', titulo: 'Premium o de costo desconocido', detalle: 'Solo con tu autorización en cada uso.' },
];

/** ¿Es gratis este modelo de la nube por su nombre? OpenRouter marca los suyos con «:free» y OpenCode Zen con «-free». */
export function modeloGratis(provider: string, apiModel: string): boolean {
  if (provider === 'openrouter') return /:free$/.test(apiModel);
  if (provider === 'opencode') return /-free$/.test(apiModel);
  return false;
}

export function nivelDe(m: Pick<CatalogModel, 'provider' | 'local' | 'cost'>): Nivel {
  if (m.local || m.provider === 'mipc' || m.provider === 'local') return 1;
  if (m.cost.tier === 'paid' || m.cost.tier === 'unknown') return 5;
  if (m.provider === 'openrouter') return 2;
  if (m.provider === 'opencode') return 3;
  return m.cost.tier === 'free_confirmed' ? 1 : 4;
}
