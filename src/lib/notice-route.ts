/** Adónde lleva tocar el aviso de trabajo. Puro: se escribe al empezar el trabajo y se lee al volver. */
export type NoticeRoute =
  | { screen: 'chat'; id: string }
  | { screen: 'taller'; path: string }
  | { screen: 'transmitir' }
  | { screen: 'finanzas'; tab?: 'pagos' }
  | { screen: 'nota'; id: string }
  | { screen: 'nota-nueva'; lista: boolean }
  | { screen: 'notas' }
  | { screen: 'materia'; auto: boolean };

export const chatRoute = (id: string): string => JSON.stringify({ screen: 'chat', id });
export const tallerRoute = (path: string): string => JSON.stringify({ screen: 'taller', path });

export const castRoute = JSON.stringify({ screen: 'transmitir' });

export function parseRoute(raw: string): NoticeRoute | null {
  // Los avisos de Finanzas, de notas con recordatorio y de la materia de Drive guardan una ruta simple; solo se aceptan estas.
  if (raw.startsWith('/')) {
    if (raw === '/finanzas') return { screen: 'finanzas' };
    if (raw === '/finanzas?tab=pagos') return { screen: 'finanzas', tab: 'pagos' };
    const note = /^\/note\?id=([\w-]{1,64})$/.exec(raw);
    if (note) return { screen: 'nota', id: note[1]! };
    if (raw === '/note' || raw === '/note?lista=1') return { screen: 'nota-nueva', lista: raw.endsWith('lista=1') };
    if (raw === '/agenda') return { screen: 'notas' };
    if (raw === '/materia-drive' || raw === '/materia-drive?auto=1') return { screen: 'materia', auto: raw.endsWith('auto=1') };
    return null;
  }
  try {
    const r = JSON.parse(raw) as { screen?: unknown; id?: unknown; path?: unknown };
    if (r.screen === 'chat' && typeof r.id === 'string') return { screen: 'chat', id: r.id };
    if (r.screen === 'taller' && typeof r.path === 'string') return { screen: 'taller', path: r.path };
    if (r.screen === 'transmitir') return { screen: 'transmitir' };
  } catch {
    // Vacío o de otra cosa.
  }
  return null;
}
