/**
 * El círculo de uso de Codex en el Taller (aprobado el 2026-12-28), como el de Claude Code: lo que Codex publica de su plan
 * (`account/rateLimits/updated` y `account/rateLimits/read`), que la app ya guarda en `useAgentCupo().codex`. Puro.
 */
import type { CodexUsage, UsageWindow } from './smo/agent-relief';

/** Una ventana que ya se reinició vale cero: la cifra vieja asustaría sin motivo (igual que con Claude). */
export const codexVentana = (w: UsageWindow | null | undefined, now: number): UsageWindow | null =>
  !w ? null : w.resetsAt !== null && w.resetsAt * 1000 <= now ? { ...w, percent: 0, resetsAt: null } : w;

/** Nombre de la ventana: por lo que dura si Codex lo dijo (5 horas, semana) y, si no, por su lugar. */
export function ventanaNombre(w: UsageWindow, lugar: 'principal' | 'segunda'): string {
  const mins = typeof w.mins === 'number' && w.mins > 0 ? w.mins : null;
  if (w.weekly) return 'Semana';
  if (mins !== null && mins % 1440 === 0) return mins === 1440 ? 'Día' : `Ventana de ${mins / 1440} días`;
  if (mins !== null && mins % 60 === 0) return `Ventana de ${mins / 60} horas`;
  if (mins !== null) return `Ventana de ${mins} minutos`;
  return lugar === 'principal' ? 'Ventana principal' : 'Segunda ventana';
}

export interface CodexCirculo {
  /** Lo que marca el círculo: la ventana principal, o 100 si consta agotado. */
  percent: number;
  principal: UsageWindow | null;
  segunda: UsageWindow | null;
  /** Hasta cuándo consta sin cupo (ms), si aún no vuelve. */
  agotadoHasta: number | null;
}

/** Lo que enseñan el círculo y su detalle: la ventana principal (la que se ve primero) y, al tocarlo, también la segunda. */
export function codexCirculo(usage: CodexUsage | null, agotadoHasta: number | null | undefined, now: number): CodexCirculo {
  const principal = codexVentana(usage?.primary, now);
  const segunda = codexVentana(usage?.secondary, now);
  const hasta = typeof agotadoHasta === 'number' && agotadoHasta > now ? agotadoHasta : null;
  return { percent: hasta !== null ? 100 : Math.round(principal?.percent ?? 0), principal, segunda, agotadoHasta: hasta };
}
