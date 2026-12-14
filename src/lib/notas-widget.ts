/** Lo que muestra el widget de notas: hasta 4 (las fijadas primero) y, con el bloqueo puesto, nada. Puro. */
import type { AgendaItem } from '@/types/chat';
import { inSection, keepOf } from './keep';
import { noteTitle } from './notes';

export interface WidgetRow {
  id: string;
  text: string;
}

export const WIDGET_ROWS = 4;

export function widgetData(items: AgendaItem[], locked: boolean): string {
  // Con el bloqueo de notas puesto, el widget (visible sin PIN) no enseña ningún título.
  if (locked) return JSON.stringify({ locked: true, rows: [] });
  const rows: WidgetRow[] = inSection(items, 'notas', '', 'recientes')
    .slice(0, WIDGET_ROWS)
    .map((n) => ({ id: n.id, text: `${keepOf(n).pinned ? '📌 ' : keepOf(n).list ? '☑ ' : ''}${noteTitle(n) || (keepOf(n).list ? 'Lista' : 'Nota')}`.slice(0, 60) }));
  return JSON.stringify({ locked: false, rows });
}
