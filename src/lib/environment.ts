/**
 * Lo que el modelo sabe de su entorno (pedido el 2026-11-30): fecha y hora, el teléfono, la app y la voz en uso. Lo que no
 * sabe se dice así; no se inventa. La ubicación y lo que aprende de cada usuario no están aquí: son decisiones del usuario.
 */
const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const pad = (n: number) => String(n).padStart(2, '0');

/** Fecha y hora en el teléfono, con la zona horaria que tiene configurada. */
export function clockText(now: Date): string {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'zona desconocida';
  return `Hoy es ${DAYS[now.getDay()]} ${now.getDate()} de ${MONTHS[now.getMonth()]} de ${now.getFullYear()}, ${pad(now.getHours())}:${pad(now.getMinutes())} (${zone}).`;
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
  /** Ubicación aproximada, solo si esta pregunta la pidió (P55-B). */
  place?: string | null;
}

export function environmentText(now: Date, s: Surroundings): string {
  return [
    clockText(now),
    `Estás en un teléfono (${s.device}) dentro de la app PyroHorns, versión ${s.build}, escrita en React Native y Expo, con un motor de inferencia propio en C++ (llama.cpp y whisper).`,
    `El dictado usa ${s.voice}. Tú no ves la pantalla ni el micrófono: recibes el texto que la app te da.`,
    'No conoces la ubicación del usuario ni su nombre salvo que lo diga en la conversación o aparezca abajo; no los inventes.',
    s.place ? s.place : '',
    s.profile?.length ? `Lo que el usuario escribió sobre sí mismo (es suyo; úsalo sin repetirlo de más): ${s.profile.slice(0, 12).map((t) => t.slice(0, 200)).join(' | ')}.` : '',
  ].filter(Boolean).join(' ');
}
