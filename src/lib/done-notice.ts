/**
 * Aviso de «terminó» (pedido del usuario, 2026-12-20): cada tarea que la app hace por ti (respuestas del chat, turnos del Taller,
 * descargas, instalaciones, importaciones…) avisa al terminar con su título y un resumen, si la app no está a la vista.
 * Siempre activo; se silencia desde los ajustes de Android (canal «Tareas terminadas»), como en cualquier app. Puro salvo `post`.
 */
import type { DoneInfo } from './background';

export const TEXT_MAX = 160;
export const TITLE_MAX = 60;

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** Resumen corto de un texto largo (una respuesta): sin Markdown, en una línea. */
export function summarize(text: string, max = TEXT_MAX): string {
  const plain = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^[#>*\-+\s]+/gm, '')
    .replace(/[*_~]{1,3}/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return clip(plain, max);
}

/** «Descargando un modelo…» → «Descargando un modelo». */
export const cleanLabel = (label: string): string => label.replace(/[….\s]+$/, '').trim();

export function duration(ms: number): string {
  const s = Math.max(1, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m} min${s % 60 ? ` ${s % 60} s` : ''}` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

export interface Notice {
  title: string;
  text: string;
}

/** El aviso de una tarea terminada: lo que dio quien la hizo, o título y duración a partir de su rótulo. */
export function buildNotice(label: string, ms: number, info?: DoneInfo): Notice {
  const name = cleanLabel(label) || 'Tarea';
  const title = clip(info?.title ?? `${info?.failed ? 'Falló' : 'Terminó'}: ${name}`, TITLE_MAX);
  const text = info?.text ? summarize(info.text) : `${info?.failed ? 'No se pudo completar' : 'Listo'} · tardó ${duration(ms)}. Toca para verlo.`;
  return { title, text: text || `Tardó ${duration(ms)}.` };
}
