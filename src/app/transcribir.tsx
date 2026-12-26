import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Glass } from '@/components/glass';
import { Group, Item } from '@/components/list';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { keepWorking } from '@/lib/background';
import { errorSummary } from '@/lib/log';
import { pickDocuments } from '@/lib/pick';
import { longAnswer } from '@/lib/engine';
import { cleanArtifact } from '@/lib/estudio';
import { duration } from '@/lib/transcribe';
import { dictationReady, transcribeFile } from '@/lib/transcribe-file';
import { uid, useChat } from '@/store/chat';
import { Alert } from '@/components/dialog';
import { Spinner } from '@/components/spinner';

/** Escoger un audio (también una nota de voz recibida) y pasarlo a texto sin que salga del teléfono. */
export default function Transcribir() {
  const [busy, setBusy] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [steps, setSteps] = useState('');
  const { uri: shared, t } = useLocalSearchParams<{ uri?: string; t?: string }>();
  const stop = useRef(false);

  const transcribe = async (uri: string, label: string) => {
    if (busy) return;
    if (!dictationReady()) {
      Alert.alert('Falta la voz de dictado', 'Descárgala en Modelos.', [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Ir', onPress: () => router.push('/models') },
      ]);
      return;
    }
    stop.current = false;
    setName(label);
    setText('');
    setSteps('');
    setBusy('Leyendo el audio…');
    const done = keepWorking('Transcribiendo…');
    try {
      const result = await transcribeFile(uri, (i, total, seconds, partial) => {
        setBusy(`Transcribiendo ${duration(seconds)} de audio: parte ${Math.min(i + 1, total)} de ${total}`);
        setText(partial);
      }, () => stop.current);
      if (!stop.current && !result) Alert.alert('Sin texto', 'No se reconoció voz en ese audio.');
    } catch (e) {
      Alert.alert('No se pudo transcribir', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      done();
      setBusy(null);
    }
  };
  const run = async () => {
    const [file] = await pickDocuments({ types: ['audio/*', 'video/*', 'application/ogg'] });
    if (file) await transcribe(file.uri, file.name);
  };
  // Un audio o video compartido desde otra app (galería, WhatsApp).
  useEffect(() => {
    if (shared) void transcribe(shared, 'Compartido');
  }, [shared, t]); // eslint-disable-line react-hooks/exhaustive-deps

  /** De un video con consejos: los pasos que propone, en lista. */
  const method = async () => {
    setBusy('El modelo está sacando los pasos…');
    try {
      const answer = await longAnswer(`Esta es la transcripción de un video con consejos:\n"""\n${text.slice(0, 4000)}\n"""\n\nEscribe en español, como lista corta, solo los pasos o consejos que da. No inventes nada que no esté.`, { maxChars: 2000, onText: (t) => setSteps(cleanArtifact(t)) });
      if (answer === null) throw new Error('Esto necesita un modelo local: elige uno en el selector del chat.');
      setSteps(cleanArtifact(answer));
    } catch (e) {
      Alert.alert('No se pudo', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setBusy(null);
    }
  };

  const save = () => {
    useChat.getState().saveItem({ id: uid(), kind: 'note', title: `Audio: ${name}`, text: `${steps ? `## Pasos\n${steps}\n\n## Transcripción\n` : ''}${text}\n\n#audio`, createdAt: Date.now(), updatedAt: Date.now() });
    Alert.alert('Guardada', 'Está en Notas, con la etiqueta #audio.');
  };

  return (
    <Screen>
      <BackHeader title="Transcribir audio" subtitle="De un archivo a texto, sin salir del teléfono" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
        <Group>
          <Item first icon="folder" title="Elegir un audio" subtitle="Nota de voz, grabación o el sonido de un video" onPress={() => void run()} />
        </Group>
        {busy ? (
          <Glass style={{ borderRadius: 18, padding: 12, flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <Spinner />
            <T size={13} style={{ flex: 1 }}>{busy}</T>
            <Pill small label="Detener" onPress={() => (stop.current = true)} />
          </Glass>
        ) : null}
        {text ? (
          <Glass raised style={{ borderRadius: 20, padding: 14, gap: 10 }}>
            <T weight="semibold" numberOfLines={1}>{name}</T>
            <T selectable>{text}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Pill small label="Copiar" onPress={() => void Clipboard.setStringAsync(text)} />
              <Pill small primary label="Guardar como nota" onPress={save} />
              {busy ? null : <Pill small label="Sacar los pasos" onPress={() => void method()} />}
            </View>
            {steps ? <T selectable>{steps}</T> : null}
          </Glass>
        ) : null}
        <T size={11} tone="muted">Usa el modelo de dictado elegido en Modelos. Está pensado para español. También puedes compartirle a PyroHorns un video guardado.</T>
      </ScrollView>
    </Screen>
  );
}
