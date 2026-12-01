/** Frase de ubicación para el modelo (P55-E): la localidad más cercana, a cuántos km, y la siguiente. Pura, sin el teléfono. */
export interface NearPlace {
  name: string;
  cc: string;
  km: number;
  dir: string;
}

/** Nombre del país en español a partir de su código (CL → Chile). Si no se conoce, el propio código. */
export function countryName(cc: string): string {
  try {
    return new Intl.DisplayNames(['es'], { type: 'region' }).of(cc) ?? cc;
  } catch {
    return cc;
  }
}

export function placeSentence(near: NearPlace[], minutes: number): string {
  if (!near.length) return 'Hay posición del teléfono, pero no se conoce ninguna localidad. No inventes un lugar.';
  return `Ubicación aproximada del teléfono (hace ${minutes} min; con precisión de 1 km). ${describe(near)} Solo para esta respuesta; no tienes mapa: para lugares que no están aquí, dilo.`;
}

function describe([first, next]: NearPlace[]): string {
  const where =
    first!.km < 1
      ? `Estás en la localidad de ${first!.name}`
      : `Estás a ${Math.round(first!.km)} km de la localidad de ${first!.name} (${countryName(first!.cc)})`;
  const after = next ? ` La localidad más cercana que sigue es ${next.name}, ${Math.round(next.km)} km al ${next.dir}.` : '';
  return `${where}.${after}`;
}

/** Lo que se le dice al usuario al preguntar dónde está. Si la posición es antigua, se avisa de cuánto. */
export function placeAnswer(near: NearPlace[], minutes: number): string {
  if (!near.length) return 'Tengo la posición del teléfono, pero no pude saber en qué localidad estás.';
  const age = minutes < 15 ? '' : minutes < 120 ? ` Es la posición de hace ${minutes} minutos.` : ` Es la posición de hace ${Math.round(minutes / 60)} horas.`;
  return describe(near) + age;
}
