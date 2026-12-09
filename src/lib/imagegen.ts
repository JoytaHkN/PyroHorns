/**
 * P85 — «Dibuja…», «genera una imagen de…», «@imagen …»: la imagen la hace el teléfono con DreamShaper 8 LCM a
 * 512 px (el usuario quitó Stable Diffusion 1.5 el 2026-12-07). Puro: detectar la petición y armar las opciones; el motor hace el resto.
 */
const VERB = String.raw`(?:genera|generar|gen[eé]rame|crea|crear|cr[eé]ame|haz|hazme|hacer|dibuja|dibujar|dib[uú]jame|pinta|pintar|p[ií]ntame)`;
const THING = String.raw`(?:una?\s+)?(?:imagen|foto|fotograf[ií]a|dibujo|ilustraci[oó]n|retrato|paisaje|logo|ícono|icono)`;

/** Palabras del tamaño o de adorno que no describen lo que se dibuja («una imagen pequeña de…»). */
const SIZE_WORD = /^(?:peque[nñ][oa]|chic[oa]|chiquit[oa]|grande|median[oa]|nuev[oa]|bonit[oa]|lind[oa])$/i;

/** El texto de la imagen pedida (vacío si se escribió solo «@dibuja»), o null si no se pide una imagen. */
export function imageRequest(text: string): string | null {
  const t = text.trim();
  const command = t.match(/^@(?:dibuja|dibujar|imagen)(?![\p{L}])\s*([\s\S]*)$/iu);
  // «@dibuja una imagen de la cordillera»: lo que se dibuja es la cordillera.
  if (command) return command[1]!.trim().replace(new RegExp(`^${THING}\\s+(?:de|del)\\s+(?=\\S)`, 'i'), '');
  const polite = String.raw`^[\s¿¡]*(?:(?:oye|por favor|porfa)[,\s]+)?(?:(?:me\s+)?(?:puedes|podr[ií]as)\s+)?`;
  // «genera una imagen de un gato», «hazme un dibujo animado de…», «créame una imagen pequeña de…» (hasta 3 palabras en medio)
  const withThing = t.match(new RegExp(`${polite}${VERB}\\s+${THING}((?:\\s+(?!(?:de|del|con|sobre)\\s)[a-záéíóúñü]+){0,3}?)\\s+(?:de|del|con|que\\s+muestre|sobre)\\s+(.+)$`, 'is'));
  if (withThing) {
    const subject = withThing[2]!.replace(/[?¿.!]+$/u, '').trim();
    const style = withThing[1]!.trim().split(/\s+/).filter((w) => w && !SIZE_WORD.test(w)).join(' ');
    return style ? `${subject}, ${style}` : subject;
  }
  // «dibuja un gato astronauta», «píntame un atardecer» (sin «imagen»: solo con dibujar o pintar)
  const draw = t.match(new RegExp(`${polite}(?:dibuja|dibujar|dib[uú]jame|pinta|pintar|p[ií]ntame)\\s+(.+)$`, 'is'));
  return draw ? draw[1]!.replace(/[?¿.!]+$/u, '').trim() : null;
}

/** Lo que se le pide al modelo además del texto (el generador solo entiende inglés; el motor traduce). */
export const NEGATIVE = 'blurry, low quality, deformed, watermark, text, extra fingers, bad anatomy';
export const IMAGE_DEFAULTS = { width: 512, height: 512, steps: 20, cfg: 7 };

/** Orden al modelo del chat para traducir la descripción: literal, sin añadir nada (el usuario quiere justo lo que pide). */
export function englishPrompt(spanish: string): string {
  return (
    'Traduce al inglés de forma literal. No añadas, quites ni cambies nada: ni estilo, ni detalles, ni personas. ' +
    'Responde solo con la traducción, en una línea.\n' +
    'una casa azul junto al mar = a blue house by the sea\n' +
    'un cachorro dormido = a sleeping puppy\n' +
    `${spanish} =`
  );
}

/** Traducen si el del chat no puede (p. ej. no cabe en memoria). Pequeños; Qwen3 primero porque está comprobado que traduce. */
export const TRANSLATORS = ['qwen3-1.7b', 'lfm3-1.7b'];

/** El generador no entiende español: con la frase sin traducir dibuja su valor por defecto (una mujer, visto en el móvil). */
export const looksSpanish = (text: string) =>
  /[ñ¿¡]|(?<![\p{L}])(?:un|una|unos|unas|el|la|los|las|de|del|con|sobre|y|en la|en el)(?![\p{L}])/iu.test(text);

/** La respuesta del modelo, limpia; null si no sirve. */
export function cleanPrompt(raw: string): string | null {
  const first = raw.replace(/<\/?think>/g, '').split('\n').map((l) => l.trim()).filter(Boolean)[0];
  // Si repite la frase («… = a cat»), vale lo de después del «=».
  const line = first?.slice(first.lastIndexOf('=') + 1).trim().replace(/^["«“']+|["»”'.]+$/g, '');
  return line && line.length >= 3 && line.length <= 400 ? line : null;
}

/** Animales: cómo se dicen (sin tildes), el nombre en inglés y, si la palabra ya es de cría, el de la cría. */
const ANIMALS: [RegExp, string, string?][] = [
  [/\bgat(?:it)[oa]s?\b/, 'cat', 'kitten'],
  [/\bgat[oa]s?\b/, 'cat'],
  [/\b(?:perrit[oa]|cachorr[oa]|cachorrit[oa])s?\b/, 'dog', 'puppy'],
  [/\bperr[oa]s?\b/, 'dog'],
  [/\bconej(?:it)?[oa]s?\b/, 'rabbit'],
  [/\bcaball(?:it)?os?\b/, 'horse'],
  [/\bleon(?:es|cito)?\b/, 'lion'],
  [/\btigres?\b/, 'tiger'],
  [/\bos(?:it)?os?\b/, 'bear'],
  [/\bzorr(?:it)?os?\b/, 'fox'],
  [/\blob(?:it)?os?\b/, 'wolf'],
  [/\b(?:pajaro|pajarito)s?\b/, 'bird'],
  [/\belefantes?\b/, 'elephant'],
  [/\bpandas?\b/, 'panda'],
  [/\bpollit?os?\b/, 'chick'],
  [/\bdragon(?:es)?\b/, 'dragon'],
];
const PERSON_ES = /\b(?:bebes?|guagua|nin[oa]s?|hombres?|mujer(?:es)?|personas?|gente|senor(?:a|es)?|joven(?:es)?|abuel[oa]s?|familia|human[oa]s?|princesa|principe|(?:un|una|el|la) chic[oa])\b/;
const PERSON_EN = /\b(?:bab(?:y|ies)|infants?|toddlers?|child(?:ren)?|boys?|girls?|m[ae]n|wom[ae]n|persons?|people|humans?|lady)\b/i;
const QUALITY = 'highly detailed, sharp focus';

/**
 * Lo que recibe el generador. El modelo del chat es pequeño y a veces inventa: si se pide un animal (y no una persona), el
 * texto debe nombrar ese animal y ninguna persona («gatito recién nacido» salió como un bebé con orejas de gato).
 */
export function imagePrompt(spanish: string, translated: string | null): string {
  const es = spanish.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  let text = (translated ?? spanish)
    .replace(/\bbaby (cat|kitten)\b/gi, 'kitten')
    .replace(/\bbaby (dog|puppy)\b/gi, 'puppy')
    .replace(/\bnewborn baby (?=kitten|puppy)/gi, 'newborn ');
  const animals = PERSON_ES.test(es) ? [] : ANIMALS.filter(([re]) => re.test(es));
  if (animals.length) {
    const names = animals.map(([, adult, young]) => `a ${/recien nacid/.test(es) ? 'newborn ' : ''}${young ?? adult}`).join(' and ');
    const missing = animals.some(([, adult, young]) => !new RegExp(`\\b(?:${adult}${young ? `|${young}` : ''})`, 'i').test(text));
    if (PERSON_EN.test(text)) text = `${names}, animal`;
    else if (missing) text = `${names}, ${text}`;
  }
  return `${text}, ${QUALITY}`;
}

/**
 * P85: cómo se genera con cada modelo. LCM va en 6 pasos con el muestreador «lcm» y CFG 1,0 (una sola pasada por paso; el texto
 * negativo no cuenta) y el decodificador pequeño TAESD (`fastDecode`) si está instalado.
 */
export interface ImageProfile {
  id: string;
  label: string;
  /** Cómo se llama en el menú «@»: «@dibuja · anime». */
  short: string;
  modelId: string;
  steps: number;
  cfg: number;
  method: string;
  /** Decodifica con TAESD si está (mucho más rápido, algo menos de detalle). */
  fastDecode?: boolean;
}

export const TAESD_ID = 'taesd-sd15';

export const IMAGE_PROFILES: ImageProfile[] = [
  { id: 'dreamshaper-lcm', label: 'DreamShaper 8 LCM · 6 pasos', short: 'general', modelId: 'dreamshaper8-lcm', steps: 6, cfg: 1, method: 'lcm', fastDecode: true },
  { id: 'realista', label: 'Realistic Vision 6 · 6 pasos', short: 'foto', modelId: 'realistic-vision6', steps: 6, cfg: 1, method: 'euler_a', fastDecode: true },
  { id: 'anime', label: 'AnimeMix LCM · 6 pasos', short: 'anime', modelId: 'animemix-lcm', steps: 6, cfg: 1, method: 'lcm', fastDecode: true },
  // Trae su propio decodificador pequeño: no necesita TAESD.
  { id: 'sdxs', label: 'SDXS · 1 paso (borrador)', short: 'rápido', modelId: 'sdxs-512', steps: 1, cfg: 1, method: 'euler_a' },
];

/** Modo rápido (decisión del 2026-12-09): como máximo 4 pasos, ≈ un tercio menos de tiempo con algo menos de calidad. */
export const FAST_STEPS = 4;
export const stepsFor = (p: ImageProfile, fast: boolean) => (fast ? Math.min(p.steps, FAST_STEPS) : p.steps);

/** Los perfiles que se pueden usar con lo instalado, del mejor al más lento. */
export const availableProfiles = (installed: (modelId: string) => boolean) =>
  IMAGE_PROFILES.filter((p) => installed(p.modelId));

/** El perfil elegido si se puede usar; si no (o en «Automático»), el mejor de lo instalado. */
export const chosenProfile = (available: ImageProfile[], preferredId: string | null | undefined): ImageProfile | undefined =>
  available.find((p) => p.id === preferredId) ?? available[0];

/** El traductor a veces devuelve uno de sus ejemplos («naruto» salió como «una casa azul junto al mar»). */
export const isExampleEcho = (spanish: string, english: string) =>
  (/^a blue house by the sea$/i.test(english) && !/casa/i.test(spanish)) || (/^a sleeping puppy$/i.test(english) && !/cachorr|perr/i.test(spanish));

const SEXUAL = /(?<![\p{L}])(?:desnud\p{L}*|sex\p{L}*|er[oó]tic\p{L}*|porn\p{L}*|nsfw|hentai|lencer[ií]a|tetas|pechos|nude|naked|nudity|erotic|lingerie|topless|breasts?)(?![\p{L}])/iu;
const YOUNG = /(?<![\p{L}])(?:ni[nñ][oa]s?|menor(?:es)?|beb[eé]s?|infantil|colegial\p{L}*|escolar|adolescentes?|lolis?|lolita|shotas?|child(?:ren)?|kids?|teen\p{L}*|schoolgirl|schoolboy|little (?:girl|boy)|young (?:girl|boy)|underage)(?![\p{L}])/iu;

/** Estilo que dibuja rostros muy jóvenes: se pide siempre vestido y adulto. */
export const ANIME_SAFE = 'adult, fully clothed, safe for work';

/** No se generan imágenes sexuales de menores; con el estilo anime, ninguna imagen sexual. */
export function refusedImage(texts: string[], profileId?: string): boolean {
  const all = texts.join(' ');
  return SEXUAL.test(all) && (YOUNG.test(all) || profileId === 'anime');
}
