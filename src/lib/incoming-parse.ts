import { firstUrl } from '@/lib/videos-descarga';

/** Lo que otras apps envían a PyroHorns (P28-F5), ya leído del módulo nativo. Puro. */
export interface Incoming {
  /** `image`: `text` es la ruta de una copia de la imagen compartida. */
  /** `calendar`: `text` es un JSON con la orden; `media`: un audio o video compartido (copia en la caché). */
  kind: 'share' | 'create' | 'image' | 'ics' | 'calendar' | 'media' | 'torrent';
  text: string;
}

/** Una pantalla de la app con sus parámetros. */
export interface IncomingScreen {
  pathname: string;
  params: Record<string, string>;
}

/**
 * ¿Ya no hay intro que pueda tapar lo recibido? Sí cuando terminó, y también cuando la app arrancó en otra pantalla (un enlace
 * `pyrohorns://chat?…` con la app cerrada abre el chat directamente y la intro nunca sale): sin esto, todo lo compartido después en
 * esa sesión se quedaba anotado esperando una intro que no iba a terminar.
 */
export const introPassed = (introDone: boolean, pathname: string): boolean => introDone || pathname !== '/';

/**
 * La pantalla que abre lo recibido: el torrent, el audio o video (para transcribirlo), la orden de calendario, el aviso de un banco
 * conocido (`bankMail`: va a Finanzas, donde se revisa antes de guardarlo) o el texto, que abre una nota nueva sin guardar (S11).
 * null si no abre ninguna: la imagen va al chat y el .ics pregunta antes de importar.
 */
export function incomingScreen(incoming: Incoming, bankMail: boolean, now: number): IncomingScreen | null {
  const t = String(now);
  switch (incoming.kind) {
    case 'torrent':
      return { pathname: '/torrents', params: { enlace: incoming.text, t } };
    case 'media':
      return { pathname: '/transcribir', params: { uri: incoming.text, t } };
    case 'calendar':
      return { pathname: '/calendario', params: { orden: incoming.text, t } };
    case 'share':
    case 'create': {
      if (bankMail) return { pathname: '/finanzas', params: { correo: incoming.text, t } };
      // Un enlace compartido va directo a descargarlo (la pantalla lo lee sola). El texto sin enlace sigue como nota.
      const url = firstUrl(incoming.text);
      if (url) return { pathname: '/descargar-videos', params: { url, t } };
      return { pathname: '/note', params: { incoming: incoming.kind } };
    }
    default:
      return null;
  }
}

export function parseIncoming(raw: string): Incoming | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Partial<Incoming>;
    if (!d.kind || !['share', 'create', 'image', 'ics', 'calendar', 'media', 'torrent'].includes(d.kind) || typeof d.text !== 'string') return null;
    if (d.kind === 'media' && !d.text.startsWith('file://')) return null;
    if (d.kind === 'torrent' && !/^(magnet:|https:\/\/|\/)/i.test(d.text)) return null;
    if (d.kind === 'image' && !d.text.startsWith('/')) return null;
    return { kind: d.kind, text: d.text };
  } catch {
    return null;
  }
}
