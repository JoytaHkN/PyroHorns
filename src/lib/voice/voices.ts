/** Qué voces del teléfono se ofrecen para leer las respuestas y con qué velocidad y tono (P44). Lógica sin el móvil. */

export interface SystemVoice {
  identifier: string;
  language: string;
  quality?: string;
}

export interface VoiceOption {
  id: string;
  label: string;
  /** Nombre técnico de la voz, para distinguirlas. */
  detail: string;
}

export const SPEECH_RATES = [
  { value: 0.8, label: 'Lenta' },
  { value: 1, label: 'Normal' },
  { value: 1.25, label: 'Rápida' },
  { value: 1.5, label: 'Muy rápida' },
] as const;

export const SPEECH_PITCHES = [
  { value: 0.8, label: 'Grave' },
  { value: 1, label: 'Normal' },
  { value: 1.2, label: 'Agudo' },
] as const;

const REGIONS: Record<string, string> = {
  ES: 'España',
  US: 'Estados Unidos',
  MX: 'México',
  AR: 'Argentina',
  CL: 'Chile',
  CO: 'Colombia',
  PE: 'Perú',
  VE: 'Venezuela',
  '419': 'Latinoamérica',
};

/** «Voz del teléfono» sin elegir una concreta. */
export const SYSTEM_VOICE = 'sistema';

/** Elección guardada de una voz de PyroHorns (P47): «app:id:hablante» (el número de hablante del modelo). */
export const appVoiceKey = (id: string, speaker = 0) => `app:${id}:${speaker}`;

/**
 * La voz de PyroHorns elegida; sin elección, la incluida en el APK; null si se eligió una del teléfono. Sin número de
 * hablante, -1: el primero que ofrezca la voz.
 */
export function appChoice(selected: string | null, bundled: string): { id: string; speaker: number } | null {
  if (selected === null) return { id: bundled, speaker: -1 };
  const match = /^app:([a-z0-9]+)(?::(\d+))?$/.exec(selected);
  return match ? { id: match[1]!, speaker: match[2] === undefined ? -1 : Number(match[2]) } : null;
}

/** Voz propia que se usa: la elegida si es de PyroHorns; si se había elegido una del teléfono (ya no se ofrecen), la incluida. */
export function ownVoiceChoice(selected: string | null): { id: string; speaker: number } {
  return appChoice(selected, 'davefx') ?? { id: 'davefx', speaker: -1 };
}

/**
 * Los motores que no declaran sus voces reciben de Android una «voz» por idioma (es, es-ES, es-MX), llamada como el
 * idioma: son etiquetas de la misma voz (comprobado en el código de TextToSpeechService el 2026-11-30).
 */
const isLanguageTag = (id: string) => /^[a-z]{2,3}([-_]([A-Z]{2}|\d{3}))?$/.test(id);

const region = (language: string) => language.split(/[-_]/)[1]?.toUpperCase() ?? '';

/** Las voces «de red» envían a su proveedor el texto que leen; se ofrecen marcadas (elegido el 2026-11-30). */
const isNetwork = (id: string) => /network/i.test(id);

/** Voces en español del teléfono: primero las que no usan internet y, dentro de cada grupo, España primero. */
export function spanishVoices(voices: readonly SystemVoice[]): VoiceOption[] {
  const local = voices
    .filter((v) => /^(es|spa)([-_]|$)/i.test(v.language ?? ''))
    .sort(
      (a, b) =>
        Number(isNetwork(a.identifier)) - Number(isNetwork(b.identifier)) ||
        Number(region(b.language) === 'ES') - Number(region(a.language) === 'ES') ||
        region(a.language).localeCompare(region(b.language)) ||
        a.identifier.localeCompare(b.identifier),
    );
  const count: Record<string, number> = {};
  return local.map((v) => {
    const code = region(v.language);
    const place = REGIONS[code] ?? code;
    const n = (count[code] = (count[code] ?? 0) + 1);
    const name = place ? `Español (${place})` : 'Español';
    const alias = isLanguageTag(v.identifier);
    return {
      id: v.identifier,
      label: alias ? `${name} · idioma ${v.identifier}` : `${name} · voz ${n}`,
      detail: [
        alias ? 'etiqueta de idioma: suele sonar igual que las otras' : v.identifier,
        v.quality === 'Enhanced' ? 'calidad alta' : '',
        isNetwork(v.identifier) ? 'usa internet' : '',
      ]
        .filter(Boolean)
        .join(' · '),
    };
  });
}

export const rateLabel = (value: number) => SPEECH_RATES.find((r) => r.value === value)?.label ?? `×${value}`;
export const pitchLabel = (value: number) => SPEECH_PITCHES.find((p) => p.value === value)?.label ?? `×${value}`;

/** Lo que devuelve el módulo nativo sobre el motor de voz. */
export interface TtsReport {
  engine: string;
  engines: { name: string; label: string }[];
  voices: { id: string; network: boolean; installed: boolean }[];
  compared?: number;
  /** Voces que no crearon audio. */
  failed?: string[];
  distinct?: number;
  stable?: boolean;
}

export const engineLabel = (r: TtsReport) => r.engines.find((e) => e.name === r.engine)?.label ?? (r.engine || 'desconocido');

/** Líneas del informe de la Autoprueba (sin datos personales). */
export function ttsLines(r: TtsReport): string[] {
  const lines = [
    `motor: ${engineLabel(r)} (${r.engine}) · instalados: ${r.engines.map((e) => e.name).join(', ') || '—'}`,
    `voces del motor en español: ${r.voices
      .map((v) => `${v.id}${v.network ? ' [red]' : ''}${v.installed ? '' : ' [sin descargar]'}`)
      .join(', ') || '—'}`,
  ];
  if (r.failed?.length) lines.push(`voces que no crearon audio: ${r.failed.join(', ')}`);
  if (r.compared) {
    lines.push(
      !r.stable
        ? 'comparación de audio: no vale (el motor no repite el mismo audio)'
        : `comparación de audio: ${r.compared} voces sin internet suenan de ${r.distinct} forma(s) distinta(s)`,
    );
  }
  return lines;
}
