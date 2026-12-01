/**
 * Frases que graba el usuario para la Autoprueba (P62, su propuesta): su voz, en silencio y con ruido, sustituye a la voz
 * sintética del teléfono. Puro. Los audios quedan en APK IA/pruebas/audio, fuera del repositorio.
 */
export type Condition = 's' | 'a';
export const CONDITIONS: { key: Condition; label: string; heard: string }[] = [
  { key: 's', label: 'Silencio', heard: 'tu voz en silencio' },
  { key: 'a', label: 'Con ruido', heard: 'tu voz con ruido' },
];

export interface SamplePhrase {
  id: string;
  /** Lo que hay que decir; «{contacto}» es el nombre de un favorito. */
  text: string;
  /** Indicación que no se dice. */
  note?: string;
}

const phrase = (id: string, text: string, note?: string): SamplePhrase => ({ id, text, ...(note ? { note } : {}) });

export const SAMPLE_PHRASES: SamplePhrase[] = [
  phrase('01', 'El niño realiza la tarea para el colegio pasado mañana.'),
  phrase('02', 'Mañana por la tarde tengo que pasar por la farmacia antes de ir a buscar a los niños. También quiero comprar leche, huevos y pan integral para el desayuno.'),
  phrase('03', '{contacto}', 'solo el nombre'),
  phrase('04', 'Llama a {contacto}.'),
  phrase('05', 'Agenda dentista mañana a las diez.'),
  phrase('06', 'Anota comprar pan.'),
  phrase('07', 'Pon una alarma a las siete y media.'),
  phrase('08', 'Pon una alarma a las… dos.', 'para dos segundos antes de «dos»'),
  phrase('09', 'Abre el calendario del diecisiete de septiembre.'),
  phrase('10', '¿Qué tengo mañana?'),
  phrase('11', '¿Puedes llamar por teléfono?'),
  phrase('12', '¿Cuál es mi correo y mi número?'),
  phrase('13', '¿Qué sabes de mí?'),
  phrase('14', 'El niño llega mañana.'),
  phrase('15', 'Busca en internet qué es Linux.'),
  phrase('16', '¿Qué hora es?'),
  phrase('17', '¿Dónde estoy?'),
  phrase('18', 'Sí.'),
  phrase('19', 'No.'),
  phrase('20', '', 'no hables: 10 segundos del ruido del lugar, o música en la versión en silencio'),
];

export const sampleText = (p: SamplePhrase, contact: string) => p.text.replace('{contacto}', contact.trim() || '[contacto]');

export const sampleFile = (dir: string, id: string, condition: Condition) => `${dir}/${id}${condition}.wav`;

/** Número de la grabación que corresponde a una frase de la Autoprueba, o null. */
export function sampleId(text: string, contact: string | null): string | null {
  const found = SAMPLE_PHRASES.find((p) => {
    if (p.text.includes('{contacto}')) return !!contact && (text === sampleText(p, contact) || text === sampleText(p, contact).replace(/\.$/, ''));
    return p.text === text;
  });
  return found?.id ?? null;
}
