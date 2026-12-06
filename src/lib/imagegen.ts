/**
 * P85 — «Dibuja…», «genera una imagen de…», «@imagen …»: la imagen la hace el teléfono con Stable Diffusion 1.5 (decidido el
 * 2026-12-03: SD 1.5 Q4 a 512 px). Puro: detectar la petición y armar las opciones; el motor hace el resto.
 */
const VERB = String.raw`(?:genera|generar|gen[eé]rame|crea|crear|cr[eé]ame|haz|hazme|hacer|dibuja|dibujar|dib[uú]jame|pinta|pintar|p[ií]ntame)`;
const THING = String.raw`(?:una?\s+)?(?:imagen|foto|fotograf[ií]a|dibujo|ilustraci[oó]n|retrato|paisaje|logo|ícono|icono)`;

/** Palabras del tamaño o de adorno que no describen lo que se dibuja («una imagen pequeña de…»). */
const SIZE_WORD = /^(?:peque[nñ][oa]|chic[oa]|chiquit[oa]|grande|median[oa]|nuev[oa]|bonit[oa]|lind[oa])$/i;

/** El texto de la imagen pedida (vacío si se escribió solo «@dibuja»), o null si no se pide una imagen. */
export function imageRequest(text: string): string | null {
  const t = text.trim();
  const command = t.match(/^@(?:dibuja|dibujar|imagen)(?![\p{L}])\s*([\s\S]*)$/iu);
  if (command) return command[1]!.trim();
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

/** Lo que se le pide al modelo además del texto (SD 1.5 entiende mejor el inglés; el motor lo traduce si puede). */
export const NEGATIVE = 'blurry, low quality, deformed, watermark, text, extra fingers, bad anatomy';
export const IMAGE_DEFAULTS = { width: 512, height: 512, steps: 20, cfg: 7 };

/** Orden al modelo del chat para pasar la descripción a un prompt en inglés para Stable Diffusion. */
export function englishPrompt(spanish: string): string {
  return (
    `Describe en inglés, en una sola línea de menos de 40 palabras y sin comillas, una imagen para Stable Diffusion: «${spanish}». ` +
    'Solo la descripción, con estilo y detalles visuales (por ejemplo: "a cute orange cat astronaut, digital art, detailed, soft light").'
  );
}

/** La respuesta del modelo, limpia; null si no sirve. */
export function cleanPrompt(raw: string): string | null {
  const line = raw.replace(/<\/?think>/g, '').split('\n').map((l) => l.trim()).filter(Boolean)[0]?.replace(/^["«“']|["»”']$/g, '');
  return line && line.length >= 5 && line.length <= 400 ? line : null;
}

/**
 * P85 (a+b+c, 2026-12-06): cómo se genera con cada modelo. LCM (DreamShaper 8 LCM, o SD 1.5 con el LCM-LoRA) va en 6 pasos con el
 * muestreador «lcm» y CFG bajo; SD 1.5 sola, en 20 pasos con euler_a y CFG 7.
 * Velocidad (opción b, 2026-12-06): en los LCM, CFG 1,0 (una sola pasada por paso; el texto negativo deja de contar) y el decodificador
 * pequeño TAESD (`fastDecode`) si está instalado. SD 1.5 de 20 pasos se deja como referencia de calidad.
 */
export interface ImageProfile {
  id: string;
  label: string;
  modelId: string;
  loraId?: string;
  steps: number;
  cfg: number;
  method: string;
  /** Decodifica con TAESD si está (mucho más rápido, algo menos de detalle). */
  fastDecode?: boolean;
}

export const TAESD_ID = 'taesd-sd15';

export const IMAGE_PROFILES: ImageProfile[] = [
  { id: 'dreamshaper-lcm', label: 'DreamShaper 8 LCM · 6 pasos', modelId: 'dreamshaper8-lcm', steps: 6, cfg: 1, method: 'lcm', fastDecode: true },
  { id: 'sd15-lcm', label: 'SD 1.5 + LCM-LoRA · 6 pasos', modelId: 'sd15-q4', loraId: 'lcm-lora-sd15', steps: 6, cfg: 1, method: 'lcm', fastDecode: true },
  { id: 'sd15', label: 'SD 1.5 · 20 pasos', modelId: 'sd15-q4', steps: 20, cfg: 7, method: 'euler_a' },
];

/** Los perfiles que se pueden usar con lo instalado, del mejor al más lento. */
export const availableProfiles = (installed: (modelId: string) => boolean) =>
  IMAGE_PROFILES.filter((p) => installed(p.modelId) && (!p.loraId || installed(p.loraId)));

/** El perfil elegido si se puede usar; si no (o en «Automático»), el mejor de lo instalado. */
export const chosenProfile = (available: ImageProfile[], preferredId: string | null | undefined): ImageProfile | undefined =>
  available.find((p) => p.id === preferredId) ?? available[0];
