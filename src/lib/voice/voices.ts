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

const region = (language: string) => language.split(/[-_]/)[1]?.toUpperCase() ?? '';

/** Voces en español que leen en el teléfono: las «de red» enviarían el texto fuera (P25, sin nube). España primero. */
export function spanishVoices(voices: readonly SystemVoice[]): VoiceOption[] {
  const local = voices
    .filter((v) => /^(es|spa)([-_]|$)/i.test(v.language ?? '') && !/network/i.test(v.identifier))
    .sort(
      (a, b) =>
        Number(region(b.language) === 'ES') - Number(region(a.language) === 'ES') ||
        region(a.language).localeCompare(region(b.language)) ||
        a.identifier.localeCompare(b.identifier),
    );
  const count: Record<string, number> = {};
  return local.map((v) => {
    const code = region(v.language);
    const place = REGIONS[code] ?? code;
    const n = (count[code] = (count[code] ?? 0) + 1);
    return {
      id: v.identifier,
      label: `${place ? `Español (${place})` : 'Español'} · voz ${n}`,
      detail: v.quality === 'Enhanced' ? `${v.identifier} · calidad alta` : v.identifier,
    };
  });
}

export const rateLabel = (value: number) => SPEECH_RATES.find((r) => r.value === value)?.label ?? `×${value}`;
export const pitchLabel = (value: number) => SPEECH_PITCHES.find((p) => p.value === value)?.label ?? `×${value}`;
