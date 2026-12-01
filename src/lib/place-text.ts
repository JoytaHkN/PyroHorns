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
  if (!near.length) return 'No encuentro ninguna localidad cerca de la posición del teléfono: dilo si lo preguntan.';
  const [first, next] = near;
  const km = first!.km < 1 ? 'a menos de 1 km' : `a ${Math.round(first!.km)} km`;
  const where = first!.km < 1 ? `Estás en la localidad de ${first!.name}` : `Estás ${km} de la localidad de ${first!.name} (${countryName(first!.cc)})`;
  const after = next ? ` La localidad más cercana que sigue es ${next.name}, ${Math.round(next.km)} km al ${next.dir}.` : '';
  return `Ubicación aproximada del teléfono (hace ${minutes} min; con precisión de 1 km). ${where}.${after} Solo para esta respuesta; no tienes mapa: para lugares que no están aquí, dilo.`;
}
