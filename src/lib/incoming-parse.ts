/** Lo que otras apps envían a PyroHorns (P28-F5), ya leído del módulo nativo. Puro. */
export interface Incoming {
  /** `image`: `text` es la ruta de una copia de la imagen compartida. */
  /** `calendar`: `text` es un JSON con la orden; `media`: un audio o video compartido (copia en la caché). */
  kind: 'share' | 'create' | 'image' | 'ics' | 'calendar' | 'media' | 'torrent';
  text: string;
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
