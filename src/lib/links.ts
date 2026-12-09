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
