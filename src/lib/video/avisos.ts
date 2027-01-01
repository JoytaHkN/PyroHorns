/** P096: qué hace la app con lo que avisa la página del video (leer la escena en voz alta o callar). Puro, para poder probarlo. */

export interface Aviso {
  tipo: 'escena' | 'estado' | 'fin';
  narracion?: string;
  despues?: { en: number; texto: string } | null;
  jugando?: boolean;
}

/** Al empezar una escena: leer su narración (y, tras la pausa, lo que va después) si la voz está encendida; siempre se calla la anterior. */
export function accionDeAviso(a: Aviso, conVoz: boolean): { decir: { texto: string; en: number }[]; callar: boolean } {
  if (a.tipo === 'escena') {
    const decir = conVoz && a.narracion ? [{ texto: a.narracion, en: 0 }, ...(a.despues ? [{ texto: a.despues.texto, en: a.despues.en }] : [])] : [];
    return { decir, callar: true };
  }
  return { decir: [], callar: a.tipo === 'fin' || a.jugando === false };
}
