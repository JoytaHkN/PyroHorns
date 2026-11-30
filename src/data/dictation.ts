/**
 * Modelos de dictado opcionales (P48, decidido el 2026-11-30): se leen con el sherpa-onnx que ya va en el APK. La app no
 * los redistribuye: el teléfono los descarga de la publicación de sherpa-onnx y comprueba tamaño y huella.
 * Licencias y atribución en THIRD_PARTY_NOTICES.md.
 */
import type { RemoteFile } from './voices';

const RELEASE = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models';

export type DictationKind = 'canary' | 'parakeet' | 'moonshine';

export interface DictationModel {
  id: string;
  kind: DictationKind;
  name: string;
  license: string;
  /** Lo que dicen sus fichas sobre el español (no medido en este móvil). */
  detail: string;
  megabytes: number;
  source: RemoteFile;
}

export const DICTATION_MODELS: readonly DictationModel[] = [
  {
    id: 'canary',
    kind: 'canary',
    name: 'Canary 180M flash (NVIDIA)',
    license: 'CC-BY-4.0',
    detail: 'Rápido. Error en español 3,3 % (Common Voice), según su ficha.',
    megabytes: 154,
    source: {
      url: `${RELEASE}/sherpa-onnx-nemo-canary-180m-flash-en-es-de-fr-int8.tar.bz2`,
      bytes: 153692328,
      sha256: '7a38ed8b13f014ad632b09ff8d22e0c6f1359dd046af9235d281dfae841b9ab9',
    },
  },
  {
    id: 'parakeet',
    kind: 'parakeet',
    name: 'Parakeet TDT 0.6B v3 (NVIDIA)',
    license: 'CC-BY-4.0',
    detail: 'Más preciso y más pesado (≈ 700 MB en memoria). Error en español 3,4–4,4 %, según su ficha.',
    megabytes: 487,
    source: {
      url: `${RELEASE}/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8.tar.bz2`,
      bytes: 487211443,
      sha256: '1495e91b59d7fc53ddca91f3431758ec99f8fa253fdb0e1e851be0f72b14b0f9',
    },
  },
  {
    id: 'moonshine',
    kind: 'moonshine',
    name: 'Moonshine base español',
    license: 'Moonshine Community License (gratis por debajo de 1 M$ de ingresos al año)',
    detail: 'El más pequeño; solo español. Sus autores dicen que supera de media a Whisper small.',
    megabytes: 51,
    source: {
      url: `${RELEASE}/sherpa-onnx-moonshine-base-es-quantized-2026-02-27.tar.bz2`,
      bytes: 50846902,
      sha256: '850c3dcc5dfccc8b1feb10bb221b11d6039b6f5c626241729f46863771016383',
    },
  },
];

export const dictationById = (id: string) => DICTATION_MODELS.find((m) => m.id === id);

export const dictationStamp = (m: DictationModel) => m.source.sha256.slice(0, 16);
