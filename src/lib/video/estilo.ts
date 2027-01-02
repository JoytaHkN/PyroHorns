/**
 * P128: la ficha de estilo de los videos (la idea de «claude-mem» de los videos de ejemplo: que se acuerde de tu tipografía y tus
 * colores sin repetirlo). Un solo estilo para todos los videos de la app: lecciones, cuadernos y repasos. Puro.
 */
export type FuenteVideo = 'moderna' | 'editorial' | 'mono';

export interface EstiloVideo {
  acento: string;
  acento2: string;
  fuente: FuenteVideo;
  /** Icono de la tarjeta de arriba. */
  icono: string;
}

export const FUENTES_VIDEO: Record<FuenteVideo, { nombre: string; css: string }> = {
  moderna: { nombre: 'Moderna', css: 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif' },
  editorial: { nombre: 'Editorial', css: 'Georgia,"Times New Roman",serif' },
  mono: { nombre: 'Técnica', css: 'ui-monospace,"SFMono-Regular",Menlo,Consolas,monospace' },
};

export const ACENTOS_VIDEO: { nombre: string; acento: string; acento2: string }[] = [
  { nombre: 'Llama', acento: '#FF8A3D', acento2: '#FFD23F' },
  { nombre: 'Océano', acento: '#3B82F6', acento2: '#7DD3FC' },
  { nombre: 'Bosque', acento: '#10B981', acento2: '#A7F3D0' },
  { nombre: 'Orquídea', acento: '#A855F7', acento2: '#F0ABFC' },
];

export const ESTILO_INICIAL: EstiloVideo = { acento: '#FF8A3D', acento2: '#FFD23F', fuente: 'moderna', icono: '🔥' };

const HEX = /^#[0-9A-Fa-f]{6}$/;

/** Lo guardado puede venir roto o editado a mano: se queda con lo válido y completa con el estilo inicial. */
export function estiloValido(x: unknown): EstiloVideo {
  const o = (x && typeof x === 'object' ? x : {}) as Partial<EstiloVideo>;
  return {
    acento: typeof o.acento === 'string' && HEX.test(o.acento) ? o.acento : ESTILO_INICIAL.acento,
    acento2: typeof o.acento2 === 'string' && HEX.test(o.acento2) ? o.acento2 : ESTILO_INICIAL.acento2,
    fuente: o.fuente && o.fuente in FUENTES_VIDEO ? o.fuente : ESTILO_INICIAL.fuente,
    icono: typeof o.icono === 'string' && o.icono.length > 0 && o.icono.length <= 8 ? o.icono : ESTILO_INICIAL.icono,
  };
}

/** Las variables de CSS que usa la página del video. */
export const cssEstilo = (e: EstiloVideo): string => `:root{--ac:${e.acento};--ac2:${e.acento2};--fuente:${FUENTES_VIDEO[e.fuente].css}}`;
