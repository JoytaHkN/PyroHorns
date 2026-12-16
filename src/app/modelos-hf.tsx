import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { TextField, Tabs } from '@/components/finanzas/ui';
import { Glass } from '@/components/glass';
import { Chip, Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { CATEGORIES, collect, makeHub, estimateGB, gigabytes, order, paramsText, pickFiles, searchUrls, treeUrl, type Category, type Found, type HubFile, type Order, type Variant } from '@/lib/hf';
import { getCloudKey } from '@/lib/cloud';
import { errorSummary } from '@/lib/log';
import { scanUserModels } from '@/lib/user-models';
import { downloadFromHub, stopDownload, useDownloads } from '@/store/downloads';

/** Una consulta a la vez, con reintentos si Hugging Face pide esperar (429) y con lo ya visto guardado. Si hay llave de Hugging Face guardada, se usa: sube el límite. */
const hub = makeHub((url, init) => fetch(url, init), undefined, () => getCloudKey('huggingface'));
const get = (url: string, signal?: AbortSignal) => hub.get(url, signal);

interface Detail {
  id: string;
  model?: HubFile;
  mmproj?: HubFile;
  split?: boolean;
  none?: boolean;
}

/** Explorar Hugging Face: todos los modelos GGUF, por categoría, originales o sin restricciones, del más rápido al más lento, en Q4_K_M. */
export default function ModelosHf() {
  const downloads = useDownloads();
  const [category, setCategory] = useState<Category>('chat');
  const [variant, setVariant] = useState<Variant>('todos');
  const [by, setBy] = useState<Order>('rapido');
  const [query, setQuery] = useState('');
  const [list, setList] = useState<Found[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [limit, setLimit] = useState(60);
  const ctrl = useRef<AbortController | null>(null);

  const search = async (more = false) => {
    if (busy) return;
    const n = more ? Math.min(200, limit + 60) : 60;
    setLimit(n);
    setBusy(true);
    setDetail(null);
    ctrl.current?.abort();
    ctrl.current = new AbortController();
    try {
      let first: unknown = null;
      const responses = await Promise.all(searchUrls(category, variant, query, n).map((u) => get(u, ctrl.current!.signal).catch((e: unknown) => ((first ??= e), null))));
      if (responses.every((r) => r === null)) throw first instanceof Error && first.name === 'HubError' ? first : new Error('No se pudo conectar con Hugging Face. Revisa tu conexión.');
      setList(collect(responses, variant));
    } catch (e) {
      Alert.alert('No se pudo buscar', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setBusy(false);
    }
  };

  const open = async (f: Found) => {
    if (detail?.id === f.id) return setDetail(null);
    setDetail({ id: f.id });
    try {
      const found = pickFiles(await get(treeUrl(f.id)), category === 'vision');
      setDetail(found ? { id: f.id, ...found } : { id: f.id, none: true });
    } catch (e) {
      setDetail(null);
      Alert.alert('No se pudo ver', e instanceof Error ? e.message : errorSummary(e));
    }
  };

  const download = async (f: Found, d: Detail) => {
    if (!d.model) return;
    if (d.split) return Alert.alert('Modelo partido', 'Este modelo viene en varias partes y la app aún no las une.');
    const total = d.model.bytes + (d.mmproj?.bytes ?? 0);
    Alert.alert(`Bajar ${f.id.split('/').pop()}`, `${gigabytes(d.model.bytes)}${d.mmproj ? ` + ${gigabytes(d.mmproj.bytes)} de su complemento de visión` : ''} (Q4_K_M). Se comprueba su huella al terminar.${f.free ? '\n\nEs una versión sin restricciones: úsala bajo tu responsabilidad.' : ''}`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: `Bajar ${gigabytes(total)}`,
        onPress: () =>
          void (async () => {
            await downloadFromHub(f.id, d.model!.path, d.model!.bytes, d.model!.sha256);
            if (d.mmproj) await downloadFromHub(f.id, d.mmproj.path, d.mmproj.bytes, d.mmproj.sha256);
            scanUserModels();
          })(),
      },
    ]);
  };

  const cat = CATEGORIES.find((c) => c.id === category)!;
  const shown = list ? order(list, by) : null;
  const actives = Object.values(downloads.active);

  return (
    <Screen>
      <BackHeader title="Explorar Hugging Face" subtitle="Todos los modelos GGUF, en Q4_K_M" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Tabs items={CATEGORIES.map((c) => ({ id: c.id, label: `${c.emoji} ${c.label.split(' ')[0]}` }))} value={category} onChange={(c) => (setCategory(c), setList(null), setDetail(null))} />
        <T size={12} tone="muted">{`${cat.label}: ${cat.note}`}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {([['todos', 'Todos'], ['original', 'Originales'], ['libre', 'Sin restricciones']] as const).map(([id, label]) => (
            <Chip key={id} label={label} soft={variant !== id} onPress={() => (setVariant(id), setList(null))} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {([['rapido', 'Más rápido primero'], ['lento', 'Más lento primero'], ['populares', 'Más descargados'], ['alfabetico', 'A–Z']] as const).map(([id, label]) => (
            <Chip key={id} label={label} soft={by !== id} onPress={() => setBy(id)} />
          ))}
        </View>
        <TextField value={query} onChange={setQuery} label="Buscar por nombre (opcional)" placeholder="qwen, llama, gemma, phi…" />
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Pill primary label="Buscar" icon="search" onPress={() => void search()} />
          {busy ? <ActivityIndicator /> : null}
        </View>

        {actives.map((active) => (
          <Glass key={active.id} raised style={{ borderRadius: 18, padding: 12, gap: 6 }}>
            <T size={13} weight="semibold" numberOfLines={1}>{active.checking ? 'Comprobando la huella…' : `Bajando ${active.id.replace(/^hf:/, '')}`}</T>
            <T size={12} tone="muted">{`${gigabytes(active.done)} de ${gigabytes(active.total)}`}</T>
            <View style={{ flexDirection: 'row' }}><Pill small label="Detener" onPress={() => stopDownload(active.id)} /></View>
          </Glass>
        ))}
        {downloads.error ? <T size={12} tone="muted">{`No se pudo descargar: ${downloads.error}`}</T> : null}

        {shown ? (
          shown.length ? (
            <>
              <T size={12} tone="muted">{`${shown.length} modelos. «Más rápido» = menos parámetros (la cantidad la declara el repositorio). El tamaño de un Q4_K_M es de unos 0,6 GB por cada mil millones.`}</T>
              {shown.map((f) => {
                const d = detail?.id === f.id ? detail : null;
                return (
                  <Glass key={f.id} raised style={{ borderRadius: 18, padding: 12, gap: 6 }}>
                    <T weight="semibold" size={14} numberOfLines={2} onPress={() => void open(f)}>{f.id}</T>
                    <T size={12} tone="muted">{`${paramsText(f.params)} parámetros${f.params ? ` · ≈ ${gigabytes(estimateGB(f.params) * 1e9)}` : ''} · ${f.downloads.toLocaleString('es-CL')} descargas${f.free ? ' · sin restricciones' : ''}`}</T>
                    {detail?.id === f.id && !d?.model && !d?.none ? <ActivityIndicator /> : null}
                    {d?.none ? <T size={12} tone="muted">Este repositorio no tiene un archivo Q4_K_M con huella: no se ofrece.</T> : null}
                    {d?.model ? (
                      <>
                        <T size={12}>{`${d.model.name} · ${gigabytes(d.model.bytes)}${d.mmproj ? ` + visión ${gigabytes(d.mmproj.bytes)}` : ''}`}</T>
                        {d.split ? <T size={12} tone="muted">Viene en varias partes: la app aún no las une.</T> : null}
                        <View style={{ flexDirection: 'row' }}>
                          <Pill small primary label="Descargar" onPress={() => void download(f, d)} />
                        </View>
                      </>
                    ) : (
                      <View style={{ flexDirection: 'row' }}>
                        <Chip label="Ver archivo Q4_K_M" soft onPress={() => void open(f)} />
                      </View>
                    )}
                  </Glass>
                );
              })}
              {list!.length >= limit && limit < 200 ? <Pill label="Ver más" onPress={() => void search(true)} /> : null}
            </>
          ) : (
            <T size={13} tone="muted">No apareció nada con eso. Prueba con otras palabras o con «Todos».</T>
          )
        ) : (
          <T size={13} tone="muted">Elige la categoría y toca Buscar. Lo que bajes aparece solo en la lista de Modelos (en «Tus modelos») y en el selector del chat.</T>
        )}
        <Pill label="Volver a Modelos" onPress={() => router.back()} />
      </ScrollView>
    </Screen>
  );
}
