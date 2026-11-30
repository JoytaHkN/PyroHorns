/**
 * Voces en español de PyroHorns (P47): modelos Piper leídos con sherpa-onnx dentro de la app. Licencias y atribución en
 * THIRD_PARTY_NOTICES.md. Tamaños y huellas tomados de las fuentes; si no coinciden, la voz no se instala.
 */
const RELEASE = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models';
const MLS = 'https://huggingface.co/csukuangfj/vits-piper-es_ES-mls_10246-low/resolve/308471a6fae64f9ba25d53241cede306c2a917f1';

export interface RemoteFile {
  url: string;
  bytes: number;
  sha256: string;
}

export type VoiceSource = ({ kind: 'archive' } & RemoteFile) | { kind: 'files'; model: RemoteFile; tokens: RemoteFile };

export interface AppVoice {
  id: string;
  name: string;
  /** Licencia de los datos de la voz, según su ficha. */
  license: string;
  /** Nombres de los hablantes cuando el modelo trae más de uno. */
  speakers: readonly string[];
  megabytes: number;
  source: VoiceSource;
}

/** La que va dentro del APK (`scripts/fetch-voice-engine.sh` la mete al compilar). */
export const BUNDLED_VOICE = 'davefx';

export const APP_VOICES: readonly AppVoice[] = [
  {
    id: 'davefx',
    name: 'davefx · España',
    license: 'datos CC0',
    speakers: [],
    megabytes: 36,
    source: { kind: 'archive', url: `${RELEASE}/vits-piper-es_ES-davefx-medium-fp16.tar.bz2`, bytes: 35898551, sha256: '604087d0701eaff11319882ad2b1fac78db3d91e662f20b3e3be729fe1934d2b' },
  },
  {
    id: 'sharvard',
    name: 'sharvard · España',
    license: 'datos CC BY 3.0',
    speakers: ['hombre', 'mujer'],
    megabytes: 42,
    source: { kind: 'archive', url: `${RELEASE}/vits-piper-es_ES-sharvard-medium-fp16.tar.bz2`, bytes: 41936560, sha256: '72bca80bba7ab78e3a49d97393840e2452f2b7c42370e9f1d5b0762b70b911ee' },
  },
  {
    id: 'ald',
    name: 'ald · México',
    license: 'datos Unlicense',
    speakers: [],
    megabytes: 36,
    source: { kind: 'archive', url: `${RELEASE}/vits-piper-es_MX-ald-medium-fp16.tar.bz2`, bytes: 35908235, sha256: 'd3c7fb175f06d40595a135140af17f8ca553001ec35bda256977405a39879ad4' },
  },
  {
    id: 'carlfm',
    name: 'carlfm · España (calidad baja)',
    license: 'datos de dominio público',
    speakers: [],
    megabytes: 27,
    source: { kind: 'archive', url: `${RELEASE}/vits-piper-es_ES-carlfm-x_low.tar.bz2`, bytes: 26520563, sha256: '15585c5add2ab1915ce69e8c966c7c9fb0b6afb21f9b92f18110fda5a4787f99' },
  },
  {
    id: 'daniela',
    name: 'daniela · Argentina',
    license: 'datos CC BY-SA 4.0 · modelo base sin verificar',
    speakers: [],
    megabytes: 59,
    source: { kind: 'archive', url: `${RELEASE}/vits-piper-es_AR-daniela-high-fp16.tar.bz2`, bytes: 58533984, sha256: 'efe8b6a931c61cdc0b4b41ba79af089b4b25f637ea45c90c7cca61884cbe0dd1' },
  },
  {
    id: 'claude',
    name: 'claude · México',
    license: 'declara Apache-2.0 · origen de los datos sin verificar',
    speakers: [],
    megabytes: 36,
    source: { kind: 'archive', url: `${RELEASE}/vits-piper-es_MX-claude-high-fp16.tar.bz2`, bytes: 35879528, sha256: '0cd86b81d1dfb40babb0d7f2c821451a7d661f825ab16a023a6e79d653e206cf' },
  },
  {
    id: 'mls10246',
    name: 'mls 10246 · España (calidad baja)',
    license: 'datos CC BY 4.0 · modelo base sin verificar',
    speakers: [],
    megabytes: 63,
    source: { kind: 'files', model: { url: `${MLS}/es_ES-mls_10246-low.onnx`, bytes: 63104654, sha256: '4ca269892c94a61bcce7fe58c2444059b96b76e74427c36538d0d3611f5644bc' }, tokens: { url: `${MLS}/tokens.txt`, bytes: 763, sha256: '42d1a69ed2b91a51928a711aa228ed9f3dc021c6d359a3e9c4f37eb1d20f80bd' } },
  },
];
