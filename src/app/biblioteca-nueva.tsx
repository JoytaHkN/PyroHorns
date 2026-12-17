import { Switch, useToast } from 'heroui-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { Glass } from '@/components/glass';
import { Group, Item, ProgressBar, SectionLabel } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { addFiles, embedModelPath, pickFiles, pickFolderFiles, searchLibrary, type Found, type Picked } from '@/lib/doc-index';
import { EMBED_MODEL_ID, KIND_LABEL, OCR_DATA, sourceSummary, type DocKind } from '@/lib/documents';
import { errorSummary } from '@/lib/log';
import { installOcr, ocrInstalled } from '@/lib/ocr';
import { useChat } from '@/store/chat';
import { downloadModel, useDownloads } from '@/store/downloads';
import { useLibrary } from '@/store/library';
import { useSettings } from '@/store/settings';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';

interface Source {
  label: string;
  files: Picked[];
}

const STEPS = ['Nombre', 'Fuentes', 'Revisar', 'Crear y probar'];

/** Asistente para crear una biblioteca de consulta: nombre → fuentes → revisión → creación y prueba. */
export default function NuevaBiblioteca() {
  const pal = usePalette();
  const { toast } = useToast();
  const [step, setStep] = useState(0);
  const initial = useLocalSearchParams<{ name?: string }>().name;
  const [name, setName] = useState(initial ?? '');
  const [sources, setSources] = useState<Source[]>([]);
  const [, setReady] = useState(0);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [question, setQuestion] = useState('');
  const [found, setFound] = useState<Found[] | null>(null);
  const [asking, setAsking] = useState(false);
  const progress = useLibrary((s) => s.progress);
  const stopping = useLibrary((s) => s.stopping);
  const last = useLibrary((s) => s.last);
  const active = useDownloads((s) => s.active[EMBED_MODEL_ID] ?? null);
  // Las fuentes de un Cuaderno no son «bibliotecas»: viven en su propio apartado (Cuadernos), no aquí.
  const allDocs = useChat((s) => s.docs);
  const docs = useMemo(() => allDocs.filter((d) => d.scope !== 'notebook'), [allDocs]);

  const library = name.trim();
  const all = useMemo(() => sources.flatMap((s) => s.files), [sources]);
  const summary = useMemo(() => sourceSummary(all), [all]);
  const exists = docs.some((d) => d.library === library);
  const created = docs.filter((d) => d.library === library);
  const model = embedModelPath();
  const hasPdf = (summary.byKind.pdf ?? 0) > 0;
  const fail = (e: unknown) => toast.show({ variant: 'danger', label: 'No se pudo', description: e instanceof Error ? e.message : errorSummary(e) });

  const addSource = async (pick: () => Promise<Source | null>) => {
    try {
      const source = await pick();
      if (source && source.files.length) setSources((list) => [...list, source]);
    } catch (e) {
      fail(e);
    }
  };
  const addPickedFiles = () =>
    addSource(async () => {
      const files = await pickFiles();
      return files.length ? { label: files.length === 1 ? files[0]!.name : `${files.length} archivos`, files } : null;
    });
  const addPickedFolder = () =>
    addSource(async () => {
      const folder = await pickFolderFiles();
      return folder ? { label: `Carpeta «${folder.name}»`, files: folder.files } : null;
    });

  const create = () => {
    setStep(3);
    setFound(null);
    void useLibrary
      .getState()
      .run((report, stopped) => addFiles(all, library, report, stopped))
      .then((r) => {
        if (r?.added) useSettings.getState().setUseDocs(true);
      })
      .catch(fail);
  };
  const ask = () => {
    if (!question.trim() || asking) return;
    setAsking(true);
    searchLibrary(library, question.trim(), 3, false, new Set(), 'library')
      .then(setFound)
      .catch(fail)
      .finally(() => setAsking(false));
  };

  const next = (
    label: string,
    onPress: () => void,
    enabled = true,
  ) => (
    <Group>
      <Item first icon="chevron" title={label} onPress={enabled ? onPress : undefined} />
    </Group>
  );

  return (
    <Screen keyboard>
      <BackHeader title="Crear biblioteca" subtitle={`Paso ${step + 1} de 4 · ${STEPS[step]}`} />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }} keyboardShouldPersistTaps="handled">
        {step === 0 ? (
          <>
            <T size={13} tone="muted">
              Una biblioteca junta documentos de un mismo tema para preguntarles después en el chat. Ponle un nombre claro, por ejemplo «Reglamentos».
            </T>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Nombre de la biblioteca"
              placeholderTextColor={pal.muted}
              accessibilityLabel="Nombre de la biblioteca"
              maxLength={60}
              style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12, color: pal.ink, fontFamily: fonts.ui, fontSize: 16 }}
            />
            {exists ? <T size={12} tone="muted">Ya existe una con ese nombre: lo que añadas se sumará a ella y no se repetirá lo que ya está.</T> : null}
            {next('Siguiente: elegir las fuentes', () => setStep(1), library.length > 0)}
          </>
        ) : null}

        {step === 1 ? (
          <>
            <T size={13} tone="muted">Añade todos los archivos y carpetas que quieras, de uno en uno o varios. Las carpetas incluyen sus subcarpetas.</T>
            <Group>
              <Item first icon="plus" title="Añadir archivos" subtitle="Uno o varios a la vez" onPress={() => void addPickedFiles()} />
              <Item icon="folder" title="Añadir una carpeta" subtitle="Con todo lo que tiene dentro" onPress={() => void addPickedFolder()} />
            </Group>
            {sources.length ? (
              <Group>
                {sources.map((s, i) => (
                  <Item
                    key={`${s.label}-${i}`}
                    first={i === 0}
                    icon="note"
                    title={s.label}
                    subtitle={`${s.files.length} ${s.files.length === 1 ? 'archivo' : 'archivos'}`}
                    end={
                      <Pressable onPress={() => setSources((list) => list.filter((_, j) => j !== i))} accessibilityRole="button" accessibilityLabel={`Quitar ${s.label}`} hitSlop={10}>
                        <T size={13} tone="muted">Quitar</T>
                      </Pressable>
                    }
                  />
                ))}
              </Group>
            ) : null}
            <T size={12} tone="muted">
              {summary.files ? `${summary.files} archivos para leer` : 'Aún no has añadido nada'}
              {summary.unsupported ? ` · ${summary.unsupported} con formato no admitido (se omiten)` : ''}
            </T>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Group>
                  <Item first icon="back" title="Atrás" onPress={() => setStep(0)} />
                </Group>
              </View>
              <View style={{ flex: 2 }}>{next('Revisar', () => setStep(2), summary.files > 0)}</View>
            </View>
          </>
        ) : null}

        {step === 2 ? (
          <>
            <Glass style={{ borderRadius: 18, padding: 14, gap: 6 }}>
              <T weight="semibold">{library}</T>
              <T size={13}>
                Se leerán {summary.files} archivos ({Object.entries(summary.byKind).map(([k, n]) => `${n} ${KIND_LABEL[k as DocKind]}`).join(', ')})
                {summary.megabytes ? `, ${summary.megabytes} MB` : ''}.
              </T>
              {summary.unsupported ? <T size={13} tone="muted">{summary.unsupported} se omiten por su formato.</T> : null}
              <T size={13} tone="muted">Cada uno se parte en fragmentos y se guarda cifrado en el teléfono. Tarda unos segundos por página; puedes detenerlo y continuar después.</T>
            </Glass>
            {!model ? (
              <Group>
                <Item
                  first
                  icon="down"
                  title={active ? 'Descargando…' : 'Descargar el modelo de búsqueda (219 MB)'}
                  subtitle="Hace falta para crear la biblioteca. Una sola vez; funciona sin internet"
                  onPress={active ? undefined : () => void downloadModel(EMBED_MODEL_ID).then(() => setReady((n) => n + 1))}
                />
              </Group>
            ) : null}
            {hasPdf ? (
              <Group>
                {ocrInstalled() ? (
                  <Item first icon="check" title="Los PDF escaneados se reconocen solos" subtitle="Reconocimiento de texto en español, instalado" />
                ) : (
                  <Item
                    first
                    icon="down"
                    title={ocrBusy ? 'Descargando…' : `Reconocer PDF escaneados (${OCR_DATA.megabytes} MB)`}
                    subtitle="Tienes PDF; si alguno es una foto de las páginas, lo necesita. Una sola vez"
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
              </Group>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Group>
                  <Item first icon="back" title="Atrás" onPress={() => setStep(1)} />
                </Group>
              </View>
              <View style={{ flex: 2 }}>{next('Crear la biblioteca', create, !!model && !progress)}</View>
            </View>
          </>
        ) : null}

        {step === 3 ? (
          <>
            {progress ? (
              <Group>
                <Item
                  first
                  icon="note"
                  title={progress.total ? `Leyendo ${Math.min(progress.total, Math.floor(progress.done) + 1)} de ${progress.total}` : 'Preparando…'}
                  subtitle={progress.name}
                  end={
                    <Pressable onPress={() => useLibrary.getState().stop()} accessibilityRole="button" hitSlop={10}>
                      <T size={13} tone="muted">{stopping ? 'Deteniendo…' : 'Detener'}</T>
                    </Pressable>
                  }
                >
                  <ProgressBar value={progress.total ? progress.done / progress.total : 0} />
                </Item>
              </Group>
            ) : (
              <>
                {last.length ? <T size={13}>{last.join('\n')}</T> : null}
                <Group>
                  <Item first icon="spark" title={`«${library}»: ${created.length} documentos`} subtitle={`${created.reduce((n, d) => n + d.chunks, 0)} fragmentos`} />
                  <Item
                    icon="search"
                    title="Usarla al preguntar en el chat"
                    end={<Switch isSelected={created.some((d) => d.active)} onSelectedChange={(v) => created.forEach((d) => useChat.getState().saveDoc({ ...d, active: v }))} />}
                  />
                  {summary.files > created.length ? <Item icon="down" title="Continuar" subtitle="Sigue donde quedó; lo ya leído no se repite" onPress={create} /> : null}
                </Group>
                {created.length ? (
                  <>
                    <SectionLabel>Prueba la biblioteca</SectionLabel>
                    <TextInput
                      value={question}
                      onChangeText={setQuestion}
                      onSubmitEditing={ask}
                      placeholder="Escribe una pregunta sobre tus documentos"
                      placeholderTextColor={pal.muted}
                      accessibilityLabel="Pregunta de prueba"
                      returnKeyType="search"
                      style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12, color: pal.ink, fontFamily: fonts.ui, fontSize: 15 }}
                    />
                    <Group>
                      <Item first icon="search" title={asking ? 'Buscando…' : 'Buscar'} onPress={ask} />
                    </Group>
                    {found?.length === 0 ? <T size={13} tone="muted">No hay nada en la biblioteca.</T> : null}
                    {found?.map((f, i) => (
                      <Glass key={i} style={{ borderRadius: 18, padding: 12, gap: 4 }}>
                        <T weight="semibold" size={13}>{`${f.doc} · parecido ${f.score.toFixed(2)}${f.score < 0.54 ? ' (bajo: el chat no lo usaría)' : ''}`}</T>
                        <T size={12} tone="muted" numberOfLines={7}>{f.text}</T>
                      </Glass>
                    ))}
                  </>
                ) : null}
                <Group>
                  <Item first icon="check" title="Listo" onPress={() => router.replace('/documentos')} />
                </Group>
              </>
            )}
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
