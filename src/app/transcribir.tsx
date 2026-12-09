import { audioChunk, audioClose, audioOpen, fileSize } from '@pyrohorns/llama';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, View } from 'react-native';
import { Glass } from '@/components/glass';
import { Group, Item } from '@/components/list';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { keepWorking } from '@/lib/background';
import { errorSummary } from '@/lib/log';
import { pickDocuments } from '@/lib/pick';
import { duration, joinChunks } from '@/lib/transcribe';
import { dictationPath, voiceModelInstalled } from '@/lib/voice/model';
import { uid, useChat } from '@/store/chat';

const THREADS = 4;

/** Escoger un audio (también una nota de voz recibida) y pasarlo a texto sin que salga del teléfono. */
export default function Transcribir() {
  const [busy, setBusy] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const stop = useRef(false);

  const run = async () => {
    if (busy) return;
    const model = dictationPath();
    // El modelo de dictado es un archivo (whisper) o una carpeta con sus pesos.
    if (!voiceModelInstalled() && !(fileSize(`${model}/tokens.txt`) > 0) && !(fileSize(model) > 0)) {
      Alert.alert('Falta la voz de dictado', 'Descárgala en Modelos.', [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Ir', onPress: () => router.push('/models') },
      ]);
      return;
    }
    let done: (() => void) | null = null;
    try {
      const [file] = await pickDocuments({ types: ['audio/*', 'video/*', 'application/ogg'] });
      if (!file) return;
      stop.current = false;
      setName(file.name);
      setText('');
      setBusy('Leyendo el audio…');
      done = keepWorking('Transcribiendo…');
      const { chunks, seconds } = await audioOpen(file.uri);
      const parts: string[] = [];
      for (let i = 0; i < chunks && !stop.current; i++) {
        setBusy(`Transcribiendo ${duration(seconds)} de audio: parte ${i + 1} de ${chunks}`);
        parts.push(await audioChunk(i, model, THREADS));
        setText(joinChunks(parts));
      }
      if (!stop.current && !joinChunks(parts)) Alert.alert('Sin texto', 'No se reconoció voz en ese audio.');
    } catch (e) {
      Alert.alert('No se pudo transcribir', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      await audioClose().catch(() => {});
      done?.();
      setBusy(null);
    }
  };

  const save = () => {
    useChat.getState().saveItem({ id: uid(), kind: 'note', title: `Audio: ${name}`, text: `${text}\n\n#audio`, createdAt: Date.now(), updatedAt: Date.now() });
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
            <ActivityIndicator />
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
            </View>
          </Glass>
        ) : null}
        <T size={11} tone="muted">Usa el modelo de dictado elegido en Modelos. Está pensado para español.</T>
      </ScrollView>
    </Screen>
  );
}
