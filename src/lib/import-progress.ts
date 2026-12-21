/** Avance de una carga de fuentes a un cuaderno: dos etapas (pasar a texto lo que no es documento, e indexar) en una sola barra. */
export interface ImportProgress {
  text: string;
  /** 0 a 1 del total; null si no se puede saber. */
  fraction: number | null;
  /** Archivo en curso (1…files) y total de la etapa. */
  file: number;
  files: number;
}

/** Peso de la primera etapa: con audios, fotos, zip o paquetes pesa mucho; con solo documentos es casi nada. */
export const convertWeight = (heavy: boolean): number => (heavy ? 0.5 : 0.05);

/** Fracción global: `within` (0 a 1) es el avance dentro de la etapa. */
export function overall(phase: 'convert' | 'index', within: number, heavy: boolean): number {
  const w = convertWeight(heavy);
  const part = Math.max(0, Math.min(1, within));
  return phase === 'convert' ? part * w : w + part * (1 - w);
}

export const percent = (fraction: number | null): string => (fraction === null ? '' : `${Math.round(Math.max(0, Math.min(1, fraction)) * 100)} %`);
