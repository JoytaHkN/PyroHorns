/**
 * Lo que el modelo sabe de su entorno (pedido el 2026-11-30): fecha y hora, el teléfono, la app y la voz en uso. Lo que no
 * sabe se dice así; no se inventa. La ubicación y lo que aprende de cada usuario no están aquí: son decisiones del usuario.
 */
const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Fecha del teléfono con su zona horaria. Sin la hora: cambiaría el texto en cada turno (la hora la contesta la app). */
export function dateText(now: Date): string {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'zona desconocida';
  return `Hoy es ${DAYS[now.getDay()]} ${now.getDate()} de ${MONTHS[now.getMonth()]} de ${now.getFullYear()} (${zone}).`;
}

/** Texto de entorno que recibe el modelo en la instrucción de sistema (corto: los modelos pequeños tienen poco contexto). */
export interface Surroundings {
  /** Fabricante, modelo y versión de Android. */
  device: string;
  /** Versión de la app (compilación y commit). */
  build: string;
  /** Modelo de dictado en uso. */
  voice: string;
  /** Lo que el usuario escribió sobre sí mismo (perfil, P55-A). */
  profile?: string[];
  /** Hay datos de contacto que no se le dan al modelo (P61). */
  hidden?: boolean;
}

/** La frase con lo que el usuario escribió sobre sí mismo: es exactamente la que recibe el modelo (y la que muestra «Mi perfil» → Privacidad). */
export const profileText = (profile?: string[]): string =>
  profile?.length ? `Lo que el usuario escribió sobre sí mismo (es suyo; úsalo sin repetirlo de más): ${profile.slice(0, 12).map((t) => t.slice(0, 200)).join(' | ')}.` : '';

export function environmentText(now: Date, s: Surroundings): string {
  return [
    dateText(now),
    `Estás en un teléfono (${s.device}) dentro de la app PyroHorns, versión ${s.build}, escrita en React Native y Expo, con un motor de inferencia propio en C++ (llama.cpp y whisper).`,
    `El dictado usa ${s.voice}. Tú no ves la pantalla ni el micrófono: recibes el texto que la app te da.`,
    'No conoces la ubicación del usuario ni su nombre salvo que lo diga en la conversación o aparezca abajo; no los inventes.',
    profileText(s.profile),
    s.hidden ? 'Su correo, teléfono y dirección los guarda la app y los contesta ella; tú no los tienes.' : '',
  ].filter(Boolean).join(' ');
}
