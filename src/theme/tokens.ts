/**
 * Colores de tema (Perfil → Tema y colores). «Plasma» es el de siempre, sin cambios; los demás se añadieron el 2026-12-10.
 * El fondo, el texto y las superficies no cambian: solo lo que lleva el color de la marca.
 */
export interface Theme {
  id: ThemeId;
  label: string;
  /** Degradado de botones y marcas. */
  colors: readonly [string, string, string];
  /** Texto sobre el degradado. */
  onPlasma: string;
  /** Texto de acento sobre el fondo. */
  ink: { dark: string; light: string };
  glow: { dark: string; light: string };
  /** La luz de color del fondo: brasa en oscuro, un tono pálido en claro. */
  ember: string;
  tint: string;
  /** Segundo acento cromático para la cuarta luz del Aurora (oscuro). */
  accent2: string;
  /** Los cuatro colores del orbe. */
  orb: readonly [string, string, string, string];
}
export type ThemeId = 'plasma' | 'aurora' | 'ocean' | 'nebula' | 'brass' | 'cherry' | 'graphite' | 'signature';

export const THEMES: readonly Theme[] = [
  { id: 'plasma', label: 'Plasma', colors: ['#FF3366', '#FF9900', '#FFCC00'], onPlasma: '#1A0B05', ink: { dark: '#FF9C66', light: '#C4133F' }, glow: { dark: 'rgba(255,90,60,0.30)', light: 'rgba(255,90,60,0.38)' }, ember: '#ff5a28', tint: '#ffd9c7', accent2: '#D9106A', orb: ['#FF3366', '#FF9900', '#FFCC00', '#FF5C29'] },
  { id: 'aurora', label: 'Aurora', colors: ['#00C2A8', '#3DDC84', '#C8F542'], onPlasma: '#04140F', ink: { dark: '#5EEAB5', light: '#046C4E' }, glow: { dark: 'rgba(0,194,168,0.30)', light: 'rgba(0,160,138,0.34)' }, ember: '#00b894', tint: '#c9f5e6', accent2: '#06B6D4', orb: ['#00C2A8', '#3DDC84', '#C8F542', '#22D3EE'] },
  { id: 'ocean', label: 'Mar profundo', colors: ['#3B82F6', '#06B6D4', '#67E8F9'], onPlasma: '#03101C', ink: { dark: '#7CC4FF', light: '#1D4ED8' }, glow: { dark: 'rgba(59,130,246,0.34)', light: 'rgba(37,99,235,0.30)' }, ember: '#2563eb', tint: '#d6e8ff', accent2: '#7C3AED', orb: ['#2563EB', '#06B6D4', '#67E8F9', '#6366F1'] },
  { id: 'nebula', label: 'Nebulosa', colors: ['#6D28D9', '#A21CAF', '#DB2777'], onPlasma: '#FFFFFF', ink: { dark: '#D9A8FF', light: '#7E22CE' }, glow: { dark: 'rgba(162,28,175,0.36)', light: 'rgba(126,34,206,0.28)' }, ember: '#8b5cf6', tint: '#ecdcff', accent2: '#EC4899', orb: ['#7C3AED', '#C026D3', '#EC4899', '#8B5CF6'] },
  { id: 'brass', label: 'Oro negro', colors: ['#C9962E', '#E9BE53', '#F8E39A'], onPlasma: '#1A1203', ink: { dark: '#F2C766', light: '#7A5200' }, glow: { dark: 'rgba(201,150,46,0.32)', light: 'rgba(183,121,31,0.30)' }, ember: '#b7791f', tint: '#f8e8c0', accent2: '#D97706', orb: ['#B7791F', '#E9BE53', '#F8E39A', '#D69E2E'] },
  { id: 'cherry', label: 'Cerezo', colors: ['#F43F5E', '#FB7185', '#FDA4AF'], onPlasma: '#25040C', ink: { dark: '#FF9DB0', light: '#BE123C' }, glow: { dark: 'rgba(244,63,94,0.32)', light: 'rgba(225,29,72,0.28)' }, ember: '#f43f5e', tint: '#ffd9df', accent2: '#BE185D', orb: ['#F43F5E', '#FB7185', '#FDA4AF', '#E11D48'] },
  { id: 'graphite', label: 'Grafito', colors: ['#94A3B8', '#CBD5E1', '#E2E8F0'], onPlasma: '#0B1220', ink: { dark: '#CBD5E1', light: '#334155' }, glow: { dark: 'rgba(148,163,184,0.28)', light: 'rgba(71,85,105,0.25)' }, ember: '#64748b', tint: '#e2e8f0', accent2: '#6366F1', orb: ['#94A3B8', '#CBD5E1', '#F1F5F9', '#64748B'] },
  { id: 'signature', label: 'Firma Plasma', colors: ['#F2005E', '#FF4400', '#FF9A00'], onPlasma: '#1A0005', ink: { dark: '#FF7055', light: '#A80020' }, glow: { dark: 'rgba(240,20,70,0.42)', light: 'rgba(210,0,45,0.36)' }, ember: '#c5003a', tint: '#ffc2cc', accent2: '#CC00C0', orb: ['#F2005E', '#FF4400', '#FF9A00', '#E00050'] },
];

export const themeById = (id: string): Theme => THEMES.find((t) => t.id === id) ?? THEMES[0]!;

/** Paradas del degradado: 0, 55 %, 100 %, ángulo 120°. */
export const STOPS = [0, 0.55, 1] as const;

/** Rojo de error para rellenos (puntos, bordes, anillos). Para texto, `pal.error` o `<T tone="error">`: se lee en los dos modos. */
export const COLOR_ERROR = '#E5484D';

export type Scheme = 'dark' | 'light';

export const palette = {
  dark: {
    page: '#101014',
    bg: '#101014',
    // Translúcidos: las superficies dejan ver el fondo (vidrio, P42).
    surface: 'rgba(255,255,255,0.075)',
    surface2: 'rgba(255,255,255,0.11)',
    raise: 'rgba(255,255,255,0.15)',
    text: '#E6E4E1',
    muted: '#9C9893',
    ink: '#FF9C66',
    line: 'rgba(255,255,255,0.13)',
    tileHi: 'rgba(255,255,255,0.10)',
    termBg: '#0F0F0F',
    termFg: '#DAD6D0',
    termDim: '#8A857E',
    glow: 'rgba(255,90,60,0.30)',
    // Texto de error: más claro que COLOR_ERROR para leerse sobre el vidrio oscuro (5,3:1).
    error: '#FF6369',
  },
  light: {
    page: '#E9E4E7',
    bg: '#F4F0F2',
    surface: 'rgba(255,255,255,0.72)',
    surface2: 'rgba(120,120,135,0.14)',
    raise: 'rgba(255,255,255,0.92)',
    text: '#1D1C1A',
    muted: '#6B6762',
    ink: '#C4133F',
    line: 'rgba(0,0,0,0.09)',
    tileHi: 'rgba(255,255,255,0.9)',
    termBg: '#1C1B1A',
    termFg: '#E8E4DE',
    termDim: '#A19B93',
    glow: 'rgba(255,90,60,0.38)',
    // Texto de error en claro: COLOR_ERROR daba 3,3:1 sobre el fondo; este, 5,4:1.
    error: '#BF1F25',
  },
} as const;

export type Palette = { [K in keyof (typeof palette)['dark']]: string };

export const fonts = {
  ui: 'Sora_400Regular',
  uiMedium: 'Sora_500Medium',
  uiSemi: 'Sora_600SemiBold',
  uiBold: 'Sora_700Bold',
  mono: 'JetBrainsMono_400Regular',
} as const;
