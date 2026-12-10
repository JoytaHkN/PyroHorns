/** Descargas grandes con una red que cobra por uso. Puro. */
export type MobileData = 'ask' | 'wifi' | 'always';

export const MOBILE_DATA: { id: MobileData; label: string }[] = [
  { id: 'ask', label: 'Preguntar' },
  { id: 'wifi', label: 'Solo con wifi' },
  { id: 'always', label: 'Descargar igual' },
];

/** Por debajo de esto no se molesta (voces, búsqueda). */
export const BIG_DOWNLOAD = 200_000_000;

export const meteredDecision = (policy: MobileData, metered: boolean, bytes: number): 'go' | 'ask' | 'wait' =>
  !metered || bytes < BIG_DOWNLOAD || policy === 'always' ? 'go' : policy === 'wifi' ? 'wait' : 'ask';
