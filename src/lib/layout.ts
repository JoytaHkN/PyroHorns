/** Cómo se reparte la pantalla según su tamaño en dp (teléfono, tablet, pantalla dividida). Puro. */
export interface Layout {
  /** El menú queda fijo a la izquierda. */
  sidebar: boolean;
  sidebarWidth: number;
  /** Ancho máximo del contenido: las líneas muy largas cansan al leer. */
  contentWidth: number;
}

/** Desde este ancho caben el menú y una columna cómoda (tablet en horizontal). */
export const SIDEBAR_FROM = 960;
/** Un teléfono apaisado es ancho pero bajo: ahí el menú fijo estorbaría. */
export const SIDEBAR_MIN_HEIGHT = 520;
export const CONTENT_WIDTH = 840;
export const SHEET_WIDTH = 640;

export function layoutFor(width: number, height: number): Layout {
  const sidebar = width >= SIDEBAR_FROM && height >= SIDEBAR_MIN_HEIGHT;
  return { sidebar, sidebarWidth: sidebar ? Math.min(340, Math.round(width * 0.27)) : 0, contentWidth: CONTENT_WIDTH };
}
