/** Lo que otras apps envían a PyroHorns (P28-F5), ya leído del módulo nativo. Puro. */
export interface Incoming {
  /** `image`: `text` es la ruta de una copia de la imagen compartida. */
  kind: 'share' | 'create' | 'image' | 'ics';
  text: string;
}

export function parseIncoming(raw: string): Incoming | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Partial<Incoming>;
    if ((d.kind !== 'share' && d.kind !== 'create' && d.kind !== 'image' && d.kind !== 'ics') || typeof d.text !== 'string') return null;
    if (d.kind === 'image' && !d.text.startsWith('/')) return null;
    return { kind: d.kind, text: d.text };
  } catch {
    return null;
  }
}
