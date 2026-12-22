import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { TextField, Tabs } from '@/components/finanzas/ui';
import { Glass } from '@/components/glass';
import { Chip, Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { CATEGORIES, collect, fitOf, installedFrom, makeHub, estimateGB, gigabytes, order, paramsText, pickFiles, readmeIntro, readmeUrl, searchUrls, summarize, treeUrl, type Category, type Found, type HubFile, type Order, type Variant } from '@/lib/hf';
import { LOCAL_MODELS } from '@/data/models';
import { ModelTile } from '@/components/model-tile';
import { ProgressBar } from '@/components/list';
import { locateModel } from '@/lib/native';
import { readMemoryInfo } from '@pyrohorns/llama';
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
  const [intro, setIntro] = useState<Record<string, string>>({});
  const ctrl = useRef<AbortController | null>(null);
  const ramGiB = (() => {
    try { const m = JSON.parse(readMemoryInfo() ?? '{}') as { totalKb?: number }; return m.totalKb ? m.totalKb / (1024 * 1024) : null; } catch { return null; }
  })();
  const files = LOCAL_MODELS.filter((m) => locateModel(m.file) !== null).map((m) => m.file);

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
    if (intro[f.id] === undefined) {
      void fetch(readmeUrl(f.id)).then((r) => (r.ok ? r.text() : '')).then((t) => setIntro((m) => ({ ...m, [f.id]: readmeIntro(t) }))).catch(() => setIntro((m) => ({ ...m, [f.id]: '' })));
    }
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
      <BackHeader title="Explorar Hugging Face" subtitle="Modelos GGUF para usar sin internet" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Glass style={{ borderRadius: 18, padding: 12, gap: 4 }}>
          <T size={13} weight="semibold">¿Qué hago aquí?</T>
          <T size={12} tone="muted">
            Busca modelos de IA en Hugging Face y bájalos al teléfono para usarlos sin conexión. Toca una tarjeta para ver qué es, de dónde viene, su licencia y si cabe en tu teléfono.
            «Parámetros» es el tamaño del modelo: más parámetros = respuestas mejores pero más lentas y más RAM. «Q4_K_M» es una compresión que lo hace unas 4 veces más liviano con poca pérdida.
          </T>
        </Glass>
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
        {downloads.error ? <T size={12} tone="muted">{`No se pudo descargar: ${downloads.error}`}</T> : null}

        {shown ? (
          shown.length ? (
            <>
              <T size={12} tone="muted">{`${shown.length} modelos. «Más rápido» = menos parámetros (la cantidad la declara el repositorio).`}</T>
              {shown.map((f) => {
                const d = detail?.id === f.id ? detail : null;
                const open_ = detail?.id === f.id;
                const sum = summarize(f, category, ramGiB);
                const fit = fitOf(f.params, ramGiB);
                const have = installedFrom(f.id, files);
                const active = actives.find((a) => a.id.startsWith(`hf:${f.id}/`));
                const fitColor = fit.level === 'comodo' ? '#2fbf71' : fit.level === 'justo' ? '#f5a524' : fit.level === 'no' ? '#E5484D' : '#8a8f98';
                return (
                  <Glass key={f.id} raised style={{ borderRadius: 20, padding: 12, gap: 8 }}>
                    <Pressable onPress={() => void open(f)} accessibilityRole="button" accessibilityState={{ expanded: open_ }} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                      <ModelTile id={f.id} />
                      <View style={{ flex: 1, gap: 2 }}>
                        <T weight="semibold" size={15} numberOfLines={2}>{sum.name}</T>
                        <T size={11} tone="muted" numberOfLines={1}>{`${sum.author} · ${paramsText(f.params)} · ≈ ${f.params ? gigabytes(estimateGB(f.params) * 1e9) : '—'} · ${(f.downloads / 1000).toFixed(f.downloads >= 10000 ? 0 : 1)}K desc.`}</T>
                      </View>
                      <T size={16} tone="muted">{open_ ? '▾' : '▸'}</T>
                    </Pressable>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
                      {have ? <Chip label="✓ Ya lo tienes" /> : null}
                      {sum.badges.map((b) => <Chip key={b} soft label={b} />)}
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: `${fitColor}22` }}>
                        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: fitColor }} />
                        <T size={11} weight="semibold">{fit.label}</T>
                      </View>
                    </View>
                    {active ? (
                      <View style={{ gap: 4 }}>
                        <ProgressBar value={active.total ? active.done / active.total : 0} />
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <T size={12} tone="muted" style={{ flex: 1 }}>{active.checking ? 'Comprobando la huella…' : `${gigabytes(active.done)} de ${gigabytes(active.total)}`}</T>
                          <Pill small label="Detener" onPress={() => stopDownload(active.id)} />
                        </View>
                      </View>
                    ) : null}
                    {open_ ? (
                      <View style={{ gap: 6 }}>
                        <T size={12} weight="semibold">Qué es</T>
                        {intro[f.id] ? <T size={12} selectable style={{ lineHeight: 18 }}>{intro[f.id]}</T> : null}
                        {sum.lines.map((l, i) => <T key={i} size={12} tone="muted" style={{ lineHeight: 18 }}>{`• ${l}`}</T>)}
                        {!d?.model && !d?.none ? <ActivityIndicator style={{ alignSelf: 'flex-start' }} /> : null}
                        {d?.none ? <T size={12} tone="muted">Este repositorio no tiene un archivo Q4_K_M con huella: no se puede bajar desde aquí.</T> : null}
                        {d?.model ? (
                          <View style={{ gap: 6 }}>
                            <T size={12}>{`Archivo: ${d.model.name} · ${gigabytes(d.model.bytes)}${d.mmproj ? ` + visión ${gigabytes(d.mmproj.bytes)}` : ''}`}</T>
                            {d.split ? <T size={12} tone="muted">Viene en varias partes: la app aún no las une.</T> : null}
                            {!active ? <View style={{ flexDirection: 'row' }}><Pill small primary icon="down" label={have ? 'Descargar otra vez' : 'Descargar'} onPress={() => void download(f, d)} /></View> : null}
                          </View>
                        ) : null}
                      </View>
                    ) : null}
                  </Glass>
                );
              })}
              {list!.length >= limit && limit < 200 ? <Pill label="Ver más" onPress={() => void search(true)} /> : null}
            </>
          ) : (
            <T size={13} tone="muted">No apareció nada con eso. Prueba con otras palabras o con «Todos».</T>
          )
        ) : (
          <T size={13} tone="muted">Elige la categoría y toca Buscar. Lo que bajes aparece solo en «Mis modelos» y en el selector del chat.</T>
        )}
        <Pill label="Volver a Modelos" onPress={() => router.back()} />
      </ScrollView>
    </Screen>
  );
}
