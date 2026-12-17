import { router } from 'expo-router';
import { Switch, useToast } from 'heroui-native';
import { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Collapsible, Group, Item, ProgressBar, SectionLabel } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { installOcr, ocrInstalled } from '@/lib/ocr';
import { addFiles, embedModelPath, importLibrary, pickFiles, pickFolderFiles, saveLibrary } from '@/lib/doc-index';
import { EMBED_MODEL_ID, LOOSE, OCR_DATA, type Doc } from '@/lib/documents';
import { errorSummary } from '@/lib/log';
import { useChat } from '@/store/chat';
import { downloadModel, useDownloads } from '@/store/downloads';
import { useLibrary } from '@/store/library';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';
import { Alert } from '@/components/dialog';

function Action({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={8}>
      <T size={13} tone="muted">
        {label}
      </T>
    </Pressable>
  );
}

const confirmRemove = (what: string, onYes: () => void) =>
  Alert.alert(`¿Quitar ${what}?`, 'Se borra de la app; tus archivos no se tocan.', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Quitar', style: 'destructive', onPress: onYes }]);

/** «Mis documentos»: se leen en el teléfono y se guardan cifrados con las conversaciones. */
export default function Documentos() {
  if (Platform.OS !== 'web') return <Documents />;
  return (
    <Screen keyboard>
      <BackHeader title="Documentos" />
      <T tone="muted" style={{ padding: 12 }}>Este apartado solo funciona en el teléfono.</T>
    </Screen>
  );
}

function Documents() {
  const { toast } = useToast();
  const pal = usePalette();
  // Las fuentes de un Cuaderno no son «bibliotecas»: viven en su propio apartado (Cuadernos), no aquí.
  const allDocs = useChat((s) => s.docs);
  const docs = useMemo(() => allDocs.filter((d) => d.scope !== 'notebook'), [allDocs]);
  const useDocs = useSettings((s) => s.useDocs);
  const active = useDownloads((s) => s.active[EMBED_MODEL_ID] ?? null);
  const progress = useLibrary((s) => s.progress);
  const stopping = useLibrary((s) => s.stopping);
  const last = useLibrary((s) => s.last);
  const [name, setName] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [, setReady] = useState(0);
  const [ocrBusy, setOcrBusy] = useState(false);
  const model = embedModelPath();

  const fail = (e: unknown) => toast.show({ variant: 'danger', label: 'No se pudo', description: e instanceof Error ? e.message : errorSummary(e) });
  const run = (work: Parameters<ReturnType<typeof useLibrary.getState>['run']>[0]) =>
    void useLibrary
      .getState()
      .run(work)
      .then((r) => {
        if (r?.added) useSettings.getState().setUseDocs(true);
      })
      .catch(fail);

  const addPicked = () =>
    run(async (report, stopped) => {
      const files = await pickFiles();
      return files.length ? addFiles(files, name.trim(), report, stopped) : null;
    });
  const addFolder = () =>
    run(async (report, stopped) => {
      const folder = await pickFolderFiles();
      return folder ? addFiles(folder.files, name.trim() || folder.name, report, stopped) : null;
    });

  const libraries = new Map<string, Doc[]>();
  for (const d of docs) libraries.set(d.library ?? '', [...(libraries.get(d.library ?? '') ?? []), d]);

  return (
    <Screen keyboard>
      <BackHeader title="Mis documentos" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }} keyboardShouldPersistTaps="handled">
        <T size={12} tone="muted">
          PDF, Word, EPUB, HTML o texto. Al preguntar, el modelo recibe solo los trozos que hablan de lo que preguntas. Los PDF que son
          fotos se reconocen con el reconocimiento de texto.
        </T>
        <Group>
          <Item first icon="search" title="Buscar en ellos al preguntar" end={<Switch isSelected={useDocs} onSelectedChange={(v) => useSettings.getState().setUseDocs(v)} />} />
          {ocrInstalled() ? null : (
            <Item
              icon="down"
              title={ocrBusy ? 'Descargando…' : `Reconocer PDF escaneados (${OCR_DATA.megabytes} MB)`}
              subtitle="Para PDF que son fotos de las páginas. Una sola vez; funciona sin internet"
              onPress={
                ocrBusy
                  ? undefined
                  : () => {
                      setOcrBusy(true);
                      installOcr()
                        .then(() => toast.show({ label: 'Reconocimiento de texto instalado' }))
                        .catch(fail)
                        .finally(() => setOcrBusy(false));
                    }
              }
            />
          )}
          {model ? null : (
            <Item
              icon="down"
              title={active ? 'Descargando…' : 'Descargar el modelo de búsqueda (219 MB)'}
              subtitle="Una sola vez; funciona sin internet"
              onPress={active ? undefined : () => void downloadModel(EMBED_MODEL_ID).then(() => setReady((n) => n + 1))}
            />
          )}
        </Group>
        {progress ? (
          <Group>
            <Item
              first
              icon="note"
              title={progress.total ? `Leyendo ${Math.min(progress.total, Math.floor(progress.done) + 1)} de ${progress.total}` : 'Preparando…'}
              subtitle={progress.name}
              end={<Action label={stopping ? 'Deteniendo…' : 'Detener'} onPress={() => useLibrary.getState().stop()} />}
            >
              <ProgressBar value={progress.total ? progress.done / progress.total : 0} />
            </Item>
          </Group>
        ) : model ? (
          <>
            <Group>
              <Item first icon="spark" title="Crear una biblioteca" subtitle="Paso a paso: nombre, fuentes, revisión y prueba" onPress={() => router.push('/biblioteca-nueva')} />
            </Group>
            <SectionLabel>Añadir rápido</SectionLabel>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Nombre de la biblioteca (opcional)"
              placeholderTextColor={pal.muted}
              accessibilityLabel="Nombre de la biblioteca"
              style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, color: pal.ink }}
            />
            <Group>
              <Item first icon="plus" title="Elegir archivos" subtitle="Uno o varios a la vez" onPress={addPicked} />
              <Item icon="folder" title="Elegir una carpeta" subtitle="Con sus subcarpetas. Al repetirla solo lee lo nuevo o cambiado" onPress={addFolder} />
              <Item icon="down" title="Cargar una biblioteca ya hecha" subtitle="Exportada por la app, o JSON / JSONL de otro programa" onPress={() => run(importLibrary)} />
            </Group>
          </>
        ) : null}
        {last.length ? <T size={12} tone="muted">{last.join('\n')}</T> : null}
        {docs.length ? <SectionLabel>Bibliotecas</SectionLabel> : null}
        {[...libraries].map(([library, list]) => {
          const on = list.filter((d) => d.active).length;
          const title = library || LOOSE;
          return (
            <Collapsible
              key={title}
              title={title}
              detail={`${list.length} documentos · ${list.reduce((n, d) => n + d.chunks, 0)} fragmentos · ${on ? `${on} en uso` : 'apagada'}`}
              open={open === title}
              onToggle={() => setOpen(open === title ? null : title)}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                <Switch isSelected={on > 0} onSelectedChange={(v) => list.forEach((d) => useChat.getState().saveDoc({ ...d, active: v }))} />
                <View style={{ flex: 1 }} />
                <Action
                  label="Exportar"
                  onPress={() => void saveLibrary(title, list).then((file) => file && toast.show({ label: `Guardada: ${file}` })).catch(fail)}
                />
                <Action label="Quitar" onPress={() => confirmRemove(`«${title}»`, () => list.forEach((d) => useChat.getState().removeDoc(d.id)))} />
              </View>
              {list.map((d) => (
                <View key={d.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <T size={13} style={{ flex: 1 }} tone={d.active ? undefined : 'muted'}>
                    {d.name}
                  </T>
                  <Switch isSelected={d.active} onSelectedChange={(v) => useChat.getState().saveDoc({ ...d, active: v })} />
                  <Action label="Quitar" onPress={() => confirmRemove(d.name, () => useChat.getState().removeDoc(d.id))} />
                </View>
              ))}
            </Collapsible>
          );
        })}
        <Group>
          <Item first icon="chat" title="Volver al chat" onPress={() => router.push('/chat')} />
        </Group>
      </ScrollView>
    </Screen>
  );
}
