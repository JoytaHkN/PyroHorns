/**
 * S11: lo que llega por un enlace `pyrohorns://` aparece en el cuadro de texto y el usuario pulsa enviar. Un enlace de fuera no
 * abre otras pantallas ni lleva parámetros a ellas.
 */
export const MAX_LINK_TEXT = 4000;

/** El texto que trae el enlace (`pyrohorns://chat?texto=…`, o `text`/`q`), o null si no trae. */
export function linkText(url: string): string | null {
  const query = url.split('#')[0]!.split('?').slice(1).join('?');
  for (const pair of query.split('&')) {
    const [key, ...rest] = pair.split('=');
    if (key !== 'texto' && key !== 'text' && key !== 'q') continue;
    try {
      const value = decodeURIComponent(rest.join('=').replace(/\+/g, ' ')).trim().slice(0, MAX_LINK_TEXT);
      if (value) return value;
    } catch {
      return null;
    }
  }
  return null;
}

export const isAppLink = (url: string) => /^pyrohorns:/i.test(url);

/**
 * S11: nada de fuera elige pantalla ni le pasa datos. Otra app puede mandar cualquier dirección y el router la seguiría; los
 * archivos y órdenes de calendario que sí se admiten los recoge `incoming.ts` por su lado. `go` vacío: no moverse.
 */
export function systemLink(url: string, initial: boolean): { go: string; draft: string | null } {
  const own = isAppLink(url);
  return { go: initial ? '/' : own ? '/chat' : '', draft: own ? linkText(url) : null };
}
