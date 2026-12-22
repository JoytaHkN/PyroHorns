/**
 * Servidores locales (IOPaint, Image Extender, vistas previas del Taller, simulaciones…): cualquier cosa que levante una página en
 * 127.0.0.1 se puede ver dentro de la app. Puro: lectura de las líneas que imprimen los programas.
 */
import { previewLine, previewUrl } from './preview';

/** Una línea de un trabajo en Debian → dirección local que se acaba de levantar (`@@listo <url>` o la que imprime un servidor de desarrollo). */
export function localUrlFromLine(line: string): string | null {
  const text = line.replace(/\u001b\[[0-9;]*m/g, '').trim();
  if (text.startsWith('@@listo ')) return previewUrl(text.slice(8)) ? text.slice(8).trim() : null;
  const event = previewLine(text);
  return event?.kind === 'url' ? event.url : null;
}

/** Nombre corto para el botón flotante. */
export function shortTitle(title: string, max = 22): string {
  const t = title.replace(/\s*\(.*\)\s*$/, '').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}
