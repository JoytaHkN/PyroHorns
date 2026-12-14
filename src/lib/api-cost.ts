/**
 * «¿Cuánto costaría esto por API?» (pedido del 2026-12-14): el Taller guarda los dólares que Claude Code calcula por cada respuesta
 * (`total_cost_usd`, a precios de la API). Aquí se comparan con lo que pagas por tu plan y con DeepSeek. Puro.
 */
import { dayKey } from './calendar';

export interface Day {
  turns: number;
  cost: number;
}

/** Cuánto vale tu plan al mes (Claude Pro: US$20). */
export const DEFAULT_PLAN = 20;

/**
 * Qué parte del costo de Claude por API habría costado con DeepSeek, medido con los tokens reales de este proyecto (2026-11-23 a 12-14):
 * ≈ US$569 en Claude contra ≈ US$15 (Flash) y ≈ US$36 (Pro, precio oficial actual). Es una estimación: depende de cuánta caché acierte.
 */
export const DEEPSEEK_SHARE = { flash: 14.6 / 569.2, pro: 35.5 / 569.2 } as const;

const DAY = 86_400_000;

/** Lo gastado en los últimos `n` días (contando hoy). */
export function lastDays(days: Record<string, Day>, n: number, now: number): { cost: number; turns: number; active: number } {
  let cost = 0;
  let turns = 0;
  let active = 0;
  for (let i = 0; i < n; i++) {
    const d = days[dayKey(new Date(now - i * DAY))];
    if (!d) continue;
    cost += d.cost;
    turns += d.turns;
    if (d.turns) active++;
  }
  return { cost, turns, active };
}

/** Cuántos días hay de datos (desde el primero guardado, con tope). */
export function daysOfData(days: Record<string, Day>, now: number, cap = 30): number {
  const first = Object.keys(days)
    .filter((k) => days[k]!.turns)
    .sort()[0];
  if (!first) return 0;
  const [y, m, d] = first.split('-').map(Number) as [number, number, number];
  return Math.min(cap, Math.max(1, Math.floor((now - new Date(y, m - 1, d).getTime()) / DAY) + 1));
}

export interface Comparison {
  /** Días con datos que entraron en el cálculo. */
  basis: number;
  /** Lo gastado en esos días y su proyección a 30 días. */
  spent: number;
  month: number;
  plan: number;
  /** Cuántas veces lo que pagas: mes ÷ plan. */
  times: number;
  flash: number;
  pro: number;
}

/** Con menos de 3 días de datos la proyección no es fiable: devuelve null. */
export function compare(days: Record<string, Day>, plan: number, now: number): Comparison | null {
  const basis = daysOfData(days, now);
  if (basis < 3) return null;
  const { cost } = lastDays(days, basis, now);
  const month = (cost / basis) * 30;
  return { basis, spent: cost, month, plan, times: plan > 0 ? month / plan : 0, flash: month * DEEPSEEK_SHARE.flash, pro: month * DEEPSEEK_SHARE.pro };
}

export const usd = (n: number): string => `US$${n >= 100 ? Math.round(n) : n.toFixed(2).replace('.', ',')}`;

/** Una frase que dice si el plan conviene frente a pagar por uso. */
export function verdict(c: Comparison): string {
  if (c.month <= c.plan) return `Por API te saldría más barato que tu plan (${usd(c.month)} contra ${usd(c.plan)}).`;
  const better = c.pro < c.plan ? 'DeepSeek Pro' : c.flash < c.plan ? 'DeepSeek Flash' : null;
  return `Tu plan rinde ${c.times.toFixed(0)} veces lo que pagas${better ? `; solo ${better} saldría más barato` : ''}.`;
}
