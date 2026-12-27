/**
 * Modelo de dictado opcional (P48). El 2026-12-01 el usuario dejó Canary y el Whisper de 190 MB (Perfil → Voz y dictado): se leen con el sherpa-onnx que ya va en el APK. La app no
 * los redistribuye: el teléfono los descarga de la publicación de sherpa-onnx y comprueba tamaño y huella.
 * Licencias y atribución en THIRD_PARTY_NOTICES.md.
 */
import type { RemoteFile } from './voices';

const RELEASE = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models';

export type DictationKind = 'canary';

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
];

export const dictationById = (id: string) => DICTATION_MODELS.find((m) => m.id === id);

export const dictationStamp = (m: DictationModel) => m.source.sha256.slice(0, 16);
