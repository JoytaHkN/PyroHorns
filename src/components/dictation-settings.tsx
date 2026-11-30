/** Modelo con el que se dicta (P48): Whisper base o grande, o Canary, Parakeet y Moonshine descargados aparte. */
import { useState } from 'react';
import { View } from 'react-native';
import { DICTATION_MODELS, type DictationModel } from '@/data/dictation';
import { errorSummary } from '@/lib/log';
import { dictationInstalled, removeDictation } from '@/lib/voice/dictation-models';
import { LARGE_VOICE_MODEL, chosenDictation, dictationModel, installVoiceModel, removeVoiceModel, voiceModelInstalled } from '@/lib/voice/model';
import { useSettings } from '@/store/settings';
import { downloadDictation, stopVoiceDownload, useVoiceDownloads } from '@/store/voice-downloads';
import { Collapsible } from './list';
import { T } from './text';
import { Heading, Row } from './voice-settings';

function progressOf(active: { done: number; total: number; checking: boolean }) {
  return active.checking ? 'Comprobando y descomprimiendo…' : `Descargando ${Math.min(99, Math.round((active.done / active.total) * 100))} % · toca para detener`;
}

function SherpaRow({ model, chosen, choose }: { model: DictationModel; chosen: boolean; choose: () => void }) {
  const active = useVoiceDownloads((s) => (s.active?.id === model.id ? s.active : null));
  useVoiceDownloads((s) => s.installed);
  const [, setRemoved] = useState(0);
  const installed = dictationInstalled(model.id);
  if (!installed || active) {
    return (
      <Row
        title={model.name}
        detail={active ? progressOf(active) : `${model.megabytes} MB · ${model.license} · ${model.detail}`}
        chosen={false}
        action={active ? 'Detener' : 'Descargar'}
        onPress={active ? stopVoiceDownload : () => void downloadDictation(model)}
      />
    );
  }
  return (
    <Row
      title={model.name}
      detail={`descargado · mantén pulsado para borrar · ${model.detail}`}
      chosen={chosen}
      onPress={choose}
      onLongPress={() => {
        removeDictation(model.id);
        setRemoved((n) => n + 1);
      }}
    />
  );
}

export function DictationSettings() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [, refresh] = useState(0);
  const error = useVoiceDownloads((s) => s.error);
  // Suscripciones: al elegir otro modelo se vuelve a pintar la lista.
  useSettings((s) => s.dictation);
  useSettings((s) => s.voiceLarge);
  useVoiceDownloads((s) => s.installed);
  const { setDictation, setVoiceLarge } = useSettings.getState();
  const own = chosenDictation();
  const whisper = own ? null : dictationModel() === LARGE_VOICE_MODEL ? 'small' : 'base';
  const largeInstalled = voiceModelInstalled(LARGE_VOICE_MODEL);
  const current = own ? DICTATION_MODELS.find((m) => m.id === own)!.name : whisper === 'small' ? 'Whisper grande' : 'Whisper base';

  const useWhisper = (large: boolean) => {
    setDictation(null);
    setVoiceLarge(large);
  };
  const installLarge = async () => {
    setBusy(`Descargando Whisper grande (${LARGE_VOICE_MODEL.megabytes} MB)…`);
    try {
      await installVoiceModel(LARGE_VOICE_MODEL);
      setBusy(null);
    } catch (e) {
      setBusy(`No se pudo instalar: ${errorSummary(e)}`);
    }
    refresh((n) => n + 1);
  };

  return (
    <Collapsible title="Modelo de dictado" detail={`${current} · pasa tu voz a texto en el teléfono`} open={open} onToggle={() => setOpen(!open)}>
      <View>
        <Heading>Whisper</Heading>
        <Row title="Whisper base" detail="60 MB · rápido, se equivoca más" chosen={whisper === 'base'} onPress={() => useWhisper(false)} />
        {largeInstalled ? (
          <Row
            title="Whisper grande (small)"
            detail="190 MB · más preciso y más lento · mantén pulsado para borrar"
            chosen={whisper === 'small'}
            onPress={() => useWhisper(true)}
            onLongPress={() => {
              removeVoiceModel(LARGE_VOICE_MODEL);
              useWhisper(false);
              refresh((n) => n + 1);
            }}
          />
        ) : (
          <Row title="Whisper grande (small)" detail={`${LARGE_VOICE_MODEL.megabytes} MB · más preciso y más lento`} chosen={false} action="Descargar" onPress={() => void installLarge()} />
        )}
      </View>
      <View>
        <Heading>Otros modelos (sherpa-onnx)</Heading>
        {DICTATION_MODELS.map((m) => (
          <SherpaRow key={m.id} model={m} chosen={own === m.id} choose={() => setDictation(m.id)} />
        ))}
      </View>
      {busy ? <T size={12}>{busy}</T> : null}
      {error ? <T size={12}>{error}</T> : null}
      <T size={11} tone="muted">
        La Autoprueba pasa la misma frase por cada modelo instalado y anota cuánto tarda y si acierta. Una sola descarga a la vez.
      </T>
    </Collapsible>
  );
}
