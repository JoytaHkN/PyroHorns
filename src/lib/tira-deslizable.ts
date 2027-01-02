/** ¿Queda contenido a la derecha de una tira que se desliza? (`margen` absorbe los decimales del desplazamiento.) */
export function quedaALaDerecha(contenido: number, visible: number, desplazado: number, margen = 4): boolean {
  return contenido - visible - desplazado > margen;
}

/**
 * Lo elegido en una tira plegable: el texto de la ficha marcada (`on`, `selected` o `soft={false}`). Con varias marcadas las junta;
 * las fichas sin texto propio se saltan. Sin ninguna marcada, vacío.
 */
export function resumenElegido(props: Record<string, unknown>[]): string {
  const nombres: string[] = [];
  for (const p of props) {
    const marcada = p.on === true || p.selected === true || p.soft === false;
    const texto = typeof p.label === 'string' ? p.label : typeof p.title === 'string' ? p.title : '';
    if (marcada && texto.trim()) nombres.push(texto.replace(/^✓\s*/, '').trim());
  }
  return nombres.join(', ');
}
