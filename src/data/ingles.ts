/**
 * Inglés: reglas para sacar palabras desde el español y situaciones para conversar. La idea (las tres terminaciones y la rutina de
 * 30 minutos) viene de videos que mandó el usuario el 2026-12-09; los ejemplos, las pronunciaciones y las excepciones son propios.
 */
export interface CognateRule {
  from: string;
  to: string;
  /** Cómo suena la terminación, en letras del español de Chile. */
  say: string;
  examples: { es: string; en: string; figurada: string }[];
  /** Cuándo no funciona. */
  traps: string;
}

export const COGNATE_RULES: CognateRule[] = [
  {
    from: '-ción',
    to: '-tion',
    say: '«-shon», muy floja: la fuerza va en la sílaba de antes.',
    examples: [
      { es: 'información', en: 'information', figurada: 'in-for-méi-shon' },
      { es: 'comunicación', en: 'communication', figurada: 'ke-miu-ni-kéi-shon' },
      { es: 'situación', en: 'situation', figurada: 'si-chu-éi-shon' },
      { es: 'educación', en: 'education', figurada: 'e-dyu-kéi-shon' },
    ],
    traps: 'No siempre: canción es «song» y habitación es «room».',
  },
  {
    from: '-dad',
    to: '-ity',
    say: '«-e-ti», floja: la fuerza va justo antes.',
    examples: [
      { es: 'realidad', en: 'reality', figurada: 'ri-á-le-ti' },
      { es: 'oportunidad', en: 'opportunity', figurada: 'a-per-tú-ne-ti' },
      { es: 'universidad', en: 'university', figurada: 'iu-ne-vér-se-ti' },
      { es: 'seguridad', en: 'security', figurada: 'se-kiú-re-ti' },
    ],
    traps: 'No siempre: verdad es «truth» y edad es «age». Ojo: «actuality» significa realidad, no actualidad.',
  },
  {
    from: '-oso / -osa',
    to: '-ous',
    say: '«-es», muy corta: nunca «óus».',
    examples: [
      { es: 'famoso', en: 'famous', figurada: 'féi-mes' },
      { es: 'nervioso', en: 'nervous', figurada: 'nér-ves' },
      { es: 'delicioso', en: 'delicious', figurada: 'de-lí-shes' },
      { es: 'curioso', en: 'curious', figurada: 'kiú-ri-es' },
    ],
    traps: 'No siempre: hermoso es «beautiful» y exitoso es «successful».',
  },
];

export const SITUATIONS = [
  { id: 'cafe', label: 'En un café', role: 'a barista in a coffee shop', opener: 'Hi! What can I get you today?', openerEs: '¡Hola! ¿Qué te sirvo hoy?' },
  { id: 'trabajo', label: 'Entrevista de trabajo', role: 'a job interviewer for an IT position', opener: 'Good morning. Can you tell me about yourself?', openerEs: 'Buenos días. ¿Puedes contarme sobre ti?' },
  { id: 'aeropuerto', label: 'En el aeropuerto', role: 'a check-in agent at an airport', opener: 'Hello! May I see your passport, please?', openerEs: '¡Hola! ¿Me muestra su pasaporte, por favor?' },
  { id: 'tienda', label: 'En una tienda', role: 'a shop assistant in a clothing store', opener: 'Hi there! Are you looking for something?', openerEs: '¡Hola! ¿Buscas algo?' },
  { id: 'conocer', label: 'Conocer a alguien', role: 'Sam, someone the user just met at a party', opener: 'Hey! I am Sam. Where are you from?', openerEs: '¡Hola! Soy Sam. ¿De dónde eres?' },
] as const;
