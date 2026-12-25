/** «Mi PC» dentro del escritorio: elegir carpeta y modelo, y ver si el motor está listo. */
import { useActivePoll } from '@/lib/use-active-poll';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { DOWNLOADS, downloadUrl } from '@/data/downloads';
import { LOCAL_MODELS } from '@/data/models';
import { desktop, type DesktopModels, type EngineStatus } from '@/lib/desktop';
import { errorSummary } from '@/lib/log';
import { Glass } from './glass';
import { Tile3D } from './icons';
import { Group, Item, ProgressBar, SectionLabel } from './list';
import { Pill } from './premium';
import { BackHeader, Screen } from './screen';
import { T } from './text';

/** Modelos de chat con URL de descarga, del más ligero al más capaz. */
const SUGGESTED_CHAT = [
  'lfm3-1.7b',
  'qwen3-1.7b',
  'cybersecqwen-4b',
  'phi-3.5-mini',
  'nemotron-nano-4b',
  'dory-4b',
  'llama-nemotron-8b',
  'nemotron-bolt-e4b',
];
/** Modelos de visión descargables. */
const SUGGESTED_VISION = ['minicpm-v-1b', 'qwen3-vl-4b-oficial', 'cosmos3-nano-vlm'];
/** Generadores de imágenes descargables. */
const SUGGESTED_IMG = ['sdxs-512', 'dreamshaper8-lcm', 'realistic-vision6', 'animemix-lcm'];

const gigas = (bytes: number) => `${(bytes / 1e9).toFixed(1).replace('.', ',')} GB`;

export function DesktopEngine() {
  const bridge = desktop!;
  const [models, setModels] = useState<DesktopModels | null>(null);
  const [status, setStatus] = useState<EngineStatus | null>(null);
  const fail = (e: unknown) => Alert.alert('No se pudo', e instanceof Error ? e.message : errorSummary(e));
  const refresh = () => void bridge.models().then(setModels, fail);

  useEffect(() => {
    refresh();
  }, []);
  useActivePoll(() => void bridge.status().then(setStatus, () => {}), 1500);
  useEffect(() => {
    void bridge.status().then(setStatus, () => {});
  }, []);

  const fetchModel = (id: string) => {
    const model = LOCAL_MODELS.find((m) => m.id === id)!;
    const source = DOWNLOADS[id]!;
    void bridge.download(downloadUrl(source, model.file), model.file, source.sha256).then((r) => {
      refresh();
      Alert.alert('Descargado', r.verified ? model.name : `${model.name}: no coincide con la huella esperada (no verificado).`);
    }, fail);
  };
  const loading = status?.running && !status.ready;
  const progress = status?.progress;

  return (
    <Screen>
      <BackHeader title="Mi PC" subtitle="El motor de este computador" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
        <Glass raised fire style={{ borderRadius: 24, padding: 16, gap: 8 }}>
          <T weight="semibold">{status?.ready ? '🟢 Motor listo' : loading ? '🟡 Cargando el modelo…' : '⚪ Motor apagado'}</T>
          <T size={13} tone="muted">{status?.model || 'Elige un modelo de la lista.'}</T>
          {!status?.running && status?.log ? <T size={11} weight="mono" tone="muted" selectable>{status.log}</T> : null}
          {status?.running ? (
            <View style={{ flexDirection: 'row' }}>
              <Pill small danger label="Apagar" icon="stop" onPress={() => void bridge.stop()} />
            </View>
          ) : null}
        </Glass>
        {models && !models.secure ? <T size={12} tone="muted">Este equipo no tiene llavero disponible: las conversaciones se guardan sin cifrar.</T> : null}

        <SectionLabel>Modelos</SectionLabel>
        <Group>
          <Item first icon="folder" tile={<Tile3D emoji="📂" size={36} />} title="Carpeta de modelos" subtitle={models?.dir ?? '…'} onPress={() => void bridge.chooseFolder().then(setModels, fail)} />
          {models?.files.map((f) => (
            <Item key={f.name} icon="chip" tile={<Tile3D emoji="🧠" size={36} />} title={f.name} subtitle={`${gigas(f.bytes)}${status?.model === f.name && status.running ? ' · en uso' : ''}`} onPress={() => void bridge.start(f.name).catch(fail)} />
          ))}
        </Group>
        {progress ? (
          <Glass style={{ borderRadius: 18, padding: 14, gap: 6 }}>
            <T size={13}>{`Descargando ${progress.file}: ${gigas(progress.done)} de ${gigas(progress.total)}`}</T>
            <ProgressBar value={progress.total ? progress.done / progress.total : 0} />
          </Glass>
        ) : (
          <>
            {[
              { label: 'Descargar · Chat', ids: SUGGESTED_CHAT },
              { label: 'Descargar · Visión', ids: SUGGESTED_VISION },
              { label: 'Descargar · Imágenes', ids: SUGGESTED_IMG },
            ].map(({ label, ids }) => {
              const pending = ids.filter((id) => {
                const m = LOCAL_MODELS.find((x) => x.id === id);
                return m && DOWNLOADS[id] && !models?.files.some((f) => f.name === m.file);
              });
              if (pending.length === 0) return null;
              return (
                <View key={label} style={{ gap: 4 }}>
                  <SectionLabel>{label}</SectionLabel>
                  <Group>
                    {pending.map((id, i) => {
                      const m = LOCAL_MODELS.find((x) => x.id === id)!;
                      return <Item key={id} first={i === 0} icon="down" title={m.name} subtitle={gigas(m.bytes)} onPress={() => fetchModel(id)} />;
                    })}
                  </Group>
                </View>
              );
            })}
          </>
        )}
        <T size={11} tone="muted">También puedes copiar tus .gguf a la carpeta. Con tarjeta gráfica caben modelos mucho más grandes que en el teléfono.</T>
        <T size={11} tone="muted">Para que el teléfono use este motor: conéctalo por cable y ejecuta «sh kubuntu/conectar.sh», o abre el túnel SSH desde su menú «Mi PC».</T>
      </ScrollView>
    </Screen>
  );
}
