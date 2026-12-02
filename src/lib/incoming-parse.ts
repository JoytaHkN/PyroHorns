/** Lo que otras apps envían a PyroHorns (P28-F5), ya leído del módulo nativo. Puro. */
export interface Incoming {
  kind: 'share' | 'create';
  text: string;
}

export function parseIncoming(raw: string): Incoming | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Partial<Incoming>;
    if ((d.kind !== 'share' && d.kind !== 'create') || typeof d.text !== 'string') return null;
    return { kind: d.kind, text: d.text };
  } catch {
    return null;
  }
}
