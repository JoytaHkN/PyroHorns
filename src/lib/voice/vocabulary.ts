/**
 * Vocabulario del dictado (P26-A1): las palabras con las que se dan las órdenes y los nombres de los contactos.
 * Las órdenes corrigen solo órdenes; los nombres van a whisper (frase inicial) y al nombre de una llamada o un correo.
 */

/** Palabras de las órdenes: un dictado que casi coincida con alguna se corrige hacia ella. */
export const COMMAND_WORDS = [
  'llama', 'llamar', 'marca', 'whatsapp', 'correo', 'anota', 'anotar', 'nota', 'tarea', 'tareas', 'pendientes',
  'agenda', 'agendar', 'evento', 'reunión', 'cita', 'calendario', 'recordatorio', 'alarma', 'despiértame',
  'temporizador', 'abre', 'muéstrame', 'hecha', 'mañana', 'pasado', 'lunes', 'martes', 'miércoles', 'jueves',
  'viernes', 'sábado', 'domingo',
];

/** Frase inicial para whisper: enseña cómo se dan las órdenes y cómo se llaman los contactos (hasta 25). */
export function whisperPrompt(names: string[]): string {
  const people = names.map((n) => n.trim()).filter(Boolean).slice(0, 25);
  const lead =
    'Dictado en español para un asistente de voz. Órdenes: «llama a Ana», «anota comprar pan», ' +
    '«agenda la reunión el viernes a las 10», «pon una alarma a las 7».';
  return people.length ? `${lead} Contactos: ${people.join(', ')}.` : lead;
}
