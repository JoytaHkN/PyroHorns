/** ¿Queda contenido a la derecha de una tira que se desliza? (`margen` absorbe los decimales del desplazamiento.) */
export function quedaALaDerecha(contenido: number, visible: number, desplazado: number, margen = 4): boolean {
  return contenido - visible - desplazado > margen;
}
