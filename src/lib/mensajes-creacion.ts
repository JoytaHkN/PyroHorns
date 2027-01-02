/**
 * Mientras un agente arma un simulador, una figura o una explicación animada, la app muestra una cuenta atrás (lo que falta,
 * no lo que pasó: contar hacia arriba parecía que nunca terminaba) y mensajes que dicen qué se está haciendo en ese momento.
 * Son estimaciones por etapas, no lo que el agente escribe de verdad (eso sigue saliendo en la línea de abajo).
 */
export type TipoCreacion = 'simulador' | 'figura' | 'animacion' | 'estudio';

/** Segundos que suele tardar cada tipo (para la cuenta atrás). */
export const ESTIMADO_S: Record<TipoCreacion, number> = { simulador: 240, figura: 210, animacion: 150, estudio: 60 };

const ETAPAS: Record<TipoCreacion, string[]> = {
  simulador: [
    'Preparando las herramientas de 3D…',
    'Leyendo la lección para elegir qué piezas mostrar…',
    'Dibujando las piezas una por una…',
    'Montando el mecanismo y sus uniones…',
    'Programando qué se mueve y cuándo…',
    'Conectando los botones con cada pieza…',
    'Poniendo los paneles que explican lo que pasa…',
    'Ajustando la cámara y la luz…',
    'Probando que todo se abra y se arme bien…',
    'Puliendo los últimos detalles…',
  ],
  figura: [
    'Leyendo la respuesta para ver qué explicar…',
    'Eligiendo el objeto que mejor lo representa…',
    'Dibujando las piezas en perspectiva isométrica…',
    'Dando volumen con luces y sombras…',
    'Poniendo las cifras y los nombres reales…',
    'Animando el movimiento con calma…',
    'Revisando que se vea bien en el teléfono…',
    'Puliendo los últimos detalles…',
  ],
  animacion: [
    'Leyendo el material para entender el tema…',
    'Decidiendo los pasos de la explicación…',
    'Dibujando los elementos del diagrama…',
    'Conectando las flechas y el orden…',
    'Animando cada paso…',
    'Revisando que se lea bien…',
    'Puliendo los últimos detalles…',
  ],
  estudio: ['Leyendo tu material…', 'Armando la respuesta…', 'Ordenando las ideas…', 'Dando los últimos toques…'],
};

/** El mensaje que toca a los `segundos` de trabajo: cambia cada `cada` segundos y se queda en el último. */
export function mensajeProactivo(tipo: TipoCreacion, segundos: number, cada = 9): string {
  const l = ETAPAS[tipo];
  return l[Math.min(l.length - 1, Math.max(0, Math.floor(segundos / cada)))] ?? '';
}

/** «≈ 3 min 20 s» o «≈ 45 s». */
export function duracionCorta(s: number): string {
  const n = Math.max(0, Math.round(s));
  const m = Math.floor(n / 60);
  return m ? `${m} min${n % 60 ? ` ${n % 60} s` : ''}` : `${n} s`;
}

/** Lo que queda (en segundos) y el texto. Si se pasa del estimado no baja de cero: dice que ya casi termina. */
export function restante(tipo: TipoCreacion, segundos: number): { falta: number; texto: string; porcentaje: number } {
  const total = ESTIMADO_S[tipo];
  const falta = Math.max(0, total - segundos);
  if (!falta) return { falta, texto: 'Ya casi está…', porcentaje: 4 };
  return { falta, texto: `Faltan ≈ ${duracionCorta(falta)}`, porcentaje: Math.max(4, Math.round((falta / total) * 100)) };
}
