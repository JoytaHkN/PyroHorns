/** Adónde lleva tocar el aviso de trabajo. Puro: se escribe al empezar el trabajo y se lee al volver. */
export type NoticeRoute = { screen: 'chat'; id: string } | { screen: 'taller'; path: string } | { screen: 'transmitir' };

export const chatRoute = (id: string): string => JSON.stringify({ screen: 'chat', id });
export const tallerRoute = (path: string): string => JSON.stringify({ screen: 'taller', path });

export const castRoute = JSON.stringify({ screen: 'transmitir' });

export function parseRoute(raw: string): NoticeRoute | null {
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
