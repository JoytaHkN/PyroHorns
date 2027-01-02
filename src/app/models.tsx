import { router } from 'expo-router';
import { ModelTile } from '@/components/model-tile';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';
import { Collapsible, Group, Item, PlasmaTag, ProgressBar, SectionLabel } from '@/components/list';
import { AREAS, areaDe, cabe, areaPorId, holgura, ordenarPorEquipo, recomendado, type AreaId } from '@/lib/mejores-modelos';
import { usePalette } from '@/theme/use-palette';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { MODES, modelForMode, type ModeId } from '@/data/agents';
import { DOWNLOADS } from '@/data/downloads';
import { CLOUD_MODELS, LOCAL_MODELS, canChat, estimateRamGiB, modelById, sizeGB, sizeText, type LocalModel } from '@/data/models';
import { ModelWheelPicker } from '@/components/model-wheel';
import type { WheelOption } from '@/lib/model-wheel';
import { TAESD_ID, availableProfiles, chosenProfile } from '@/lib/imagegen';
import { locateMmproj, locateModel } from '@/lib/native';
import { isImageModel } from '@/lib/vision';
import { Chip, Pill, SearchBar } from '@/components/premium';
import { collect, estimateGB, gigabytes, paramsText, pickFiles, ramFit, searchUrls, treeUrl, type Found } from '@/lib/hf';
import { hub } from '@/lib/hf-hub';
import { Glass } from '@/components/glass';
import { AnilloMeta } from '@/components/meta-viva';
import { File as FsFile } from 'expo-file-system';
import { downloadFromHub, downloadMmproj, downloadModel, mmprojDownloadId, stopDownload, useDownloads } from '@/store/downloads';
import { activeModelId, useSettings } from '@/store/settings';
import { hasAllFilesAccess, readMemoryInfo, requestAllFilesAccess } from '@pyrohorns/llama';
import { scanUserModels } from '@/lib/user-models';
import { Alert } from '@/components/dialog';
import { Spinner } from '@/components/spinner';

const GIB = 1024 * 1024;

export default function Models() {
  const settings = useSettings();
  const pal = usePalette();
  const active = activeModelId(settings);
  const [version, setVersion] = useState(0);
  const [filter, setFilter] = useState('');
  const refresh = useCallback(() => {
    scanUserModels();
    setVersion((v) => v + 1);
  }, []);
  useEffect(refresh, [refresh]);
  const granted = hasAllFilesAccess();
  const available = (file: string) => locateModel(file) !== null;
  const deviceRamGiB = (() => {
    try { const m = JSON.parse(readMemoryInfo() ?? '{}') as { totalKb?: number }; return m.totalKb ? m.totalKb / GIB : null; } catch { return null; }
  })();
  void version;

  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  type HfKind = 'chat' | 'vision';
  const [hfModels, setHfModels] = useState<Record<HfKind, Found[]> | null>(null);
  const [hfBusy, setHfBusy] = useState(false);
  const hfCtrl = useRef<AbortController | null>(null);
  useEffect(() => {
    setHfBusy(true);
    hfCtrl.current?.abort();
    hfCtrl.current = new AbortController();
    const signal = hfCtrl.current.signal;
    const maxGB = deviceRamGiB ? deviceRamGiB * 0.65 : 6;
    const load = (kind: HfKind) =>
      Promise.all(searchUrls(kind, 'original', '', 80).map((u) => hub.get(u, signal).catch(() => null))).then((responses) => {
        const all = collect(responses, 'original');
        const fits = all.filter((f) => f.params > 0 && estimateGB(f.params) <= maxGB).sort((a, b) => b.params - a.params).slice(0, 20);
        return fits.length ? fits : all.sort((a, b) => b.params - a.params).slice(0, 20);
      });
    Promise.all([load('chat'), load('vision')])
      .then(([chat, vision]) => setHfModels({ chat, vision }))
      .catch(() => {})
      .finally(() => setHfBusy(false));
    return () => hfCtrl.current?.abort();
  }, [deviceRamGiB]);

  interface HfDetail { id: string; model?: import('@/lib/hf').HubFile; mmproj?: import('@/lib/hf').HubFile; none?: boolean }
  const [hfDetail, setHfDetail] = useState<HfDetail | null>(null);
  const openHf = async (f: Found, kind: HfKind) => {
    if (hfDetail?.id === f.id) return setHfDetail(null);
    setHfDetail({ id: f.id });
    try {
      const found = pickFiles(await hub.get(treeUrl(f.id)), kind === 'vision');
      setHfDetail(found ? { id: f.id, ...found } : { id: f.id, none: true });
    } catch { setHfDetail(null); }
  };
  const downloadHf = (f: Found, d: HfDetail) => {
    if (!d.model) return;
    const extra = d.mmproj ? ` + ${gigabytes(d.mmproj.bytes)} de su complemento de visión` : '';
    Alert.alert(`Bajar ${f.id.split('/').pop()}`, `${gigabytes(d.model.bytes)}${extra} (Q4_K_M). Se comprueba su huella al terminar.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Bajar',
        onPress: () =>
          void (async () => {
            await downloadFromHub(f.id, d.model!.path, d.model!.bytes, d.model!.sha256);
            if (d.mmproj) await downloadFromHub(f.id, d.mmproj.path, d.mmproj.bytes, d.mmproj.sha256);
            scanUserModels();
          })(),
      },
    ]);
  };

  const modesOf = (id: string) => MODES.filter((m) => m.modelId === id).map((m) => m.label);

  const downloads = useDownloads();
  const listed = LOCAL_MODELS.filter((m) => !m.id.endsWith('-libre'));

  /** Estado y botón de descarga de un modelo. */
  const download = (m: LocalModel) => {
    const current = downloads.active[m.id] ?? null;
    if (current) {
      const share = current.total ? current.done / current.total : 0;
      return (
        <View style={{ gap: 4, marginTop: 4 }}>
          <ProgressBar value={share} />
          {current.checking ? (
            <T size={12} tone="muted">Comprobando la huella…</T>
          ) : (
            <Pressable onPress={() => stopDownload(m.id)} accessibilityRole="button" hitSlop={6}>
              <T size={12} tone="muted" weight="semibold">{`${Math.floor(share * 100)} % de ${sizeText(m)} · tocar para detener`}</T>
            </Pressable>
          )}
        </View>
      );
    }
    if (available(m.file)) {
      return downloads.unverified.includes(m.id) ? (
        <T size={12} tone="muted" style={{ marginTop: 4 }}>
          No verificado: la huella no coincide con la esperada.
        </T>
      ) : null;
    }
    if (!DOWNLOADS[m.id]) return null;
    return (
      <View style={{ marginTop: 6 }}>
        <Pill
          small
          primary
          label={`Descargar (${sizeText(m)})`}
          icon="down"
          onPress={() => void downloadModel(m.id).then(refresh)}
        />
      </View>
    );
  };

  /** Complemento de visión. */
  const mmproj = (m: LocalModel) => {
    if (!m.mmproj) return null;
    const id = mmprojDownloadId(m);
    const current = downloads.active[id] ?? null;
    const share = current?.total ? current.done / current.total : 0;
    const here = !current && locateMmproj(m) !== null;
    return (
      <View style={{ paddingTop: 8, gap: 4 }}>
        {current ? (
          <>
            <ProgressBar value={share} />
            <Pressable onPress={() => stopDownload(id)} accessibilityRole="button" hitSlop={6}>
              <T size={12} tone="muted" weight="semibold">
                {current.checking ? 'Complemento: comprobando la huella…' : `Complemento: ${Math.floor(share * 100)} % de ${m.mmproj.sizeMB} MB · tocar para detener`}
              </T>
            </Pressable>
          </>
        ) : here ? (
          <T size={12} tone="muted">
            {downloads.unverified.includes(id) ? 'Complemento de visión: no verificado (la huella no coincide).' : 'Complemento de visión en el teléfono ✓'}
          </T>
        ) : (
          <Pill
            small
            label={`Complemento de visión (${m.mmproj.sizeMB} MB)`}
            icon="down"
            onPress={() => void downloadMmproj(m).then(refresh)}
          />
        )}
        <T size={11} tone="muted">{m.mmproj.note}</T>
      </View>
    );
  };

  const [openMenu, setOpenMenu] = useState<string | null>(null);

  /** Borra el archivo del modelo del teléfono (con confirmación). */
  const removeFile = (m: LocalModel) => {
    const path = locateModel(m.file);
    if (!path) return;
    Alert.alert(`Eliminar «${m.name}»`, `Se borra ${m.file} (${sizeText(m)}) del teléfono. Podrás volver a descargarlo si está en la lista.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: () => {
          try {
            new FsFile(`file://${path}`).delete();
            if (settings.modelOverride === m.id) settings.setModelOverride(null);
          } catch (e) {
            Alert.alert('No se pudo eliminar', e instanceof Error ? e.message : 'Inténtalo otra vez.');
          }
          refresh();
        },
      },
    ]);
  };

  /** Una versión del modelo: estado, descarga y uso. */
  const version_ = (title: string, v: LocalModel) => {
    const here = available(v.file);
    const downloading = !!downloads.active[v.id];
    const state = downloading ? 'descargando' : here ? (v.id === active ? 'en uso' : 'en el teléfono') : DOWNLOADS[v.id] ? 'se puede descargar' : 'no está';
    return (
      <Collapsible
        title={`${title} · ${sizeText(v)}`}
        detail={state}
        open={downloading || openMenu === `${title}:${v.id}`}
        onToggle={() => setOpenMenu((k) => (k === `${title}:${v.id}` ? null : `${title}:${v.id}`))}
      >
        <T size={11} tone="muted" selectable>
          {v.file}
        </T>
        {download(v)}
        {here && canChat(v) ? (
          <View style={{ marginTop: 4 }}>
            <Pill
              small
              primary={v.id !== active}
              label={v.id === active ? 'En uso · tocar para quitar' : 'Usar esta versión'}
              onPress={() => settings.setModelOverride(v.id === active ? null : v.id)}
            />
          </View>
        ) : null}
        {here && !downloading ? <Pill small danger icon="trash" label="Eliminar archivo" onPress={() => removeFile(v)} /> : null}
        {!here && !DOWNLOADS[v.id] ? (
          <T size={12} tone="muted">
            Sin descarga desde la app: impórtalo.
          </T>
        ) : null}
      </Collapsible>
    );
  };

  const versions = (m: LocalModel) => {
    const libre = LOCAL_MODELS.find((x) => x.id === `${m.id}-libre`);
    return (
      <View style={{ gap: 6, marginTop: 8 }}>
        {version_(m.id === 'nemotron-bolt-uncensored' ? 'Sin restricciones' : 'Original', m)}
        {libre ? version_('Sin restricciones', libre) : null}
      </View>
    );
  };

  const imageModels = listed.filter((m) => isImageModel(m) && m.kind !== 'aux');
  const seers = [...imageModels.filter((m) => m.mmproj), ...listed.filter((m) => m.mmproj && !isImageModel(m) && locateMmproj(m) !== null)];
  const drawers = availableProfiles((id) => available(LOCAL_MODELS.find((m) => m.id === id)!.file));
  const drawer = chosenProfile(drawers, settings.imageProfileId);
  const taesd = LOCAL_MODELS.find((m) => m.id === TAESD_ID)!;
  /** Lo que va sobre la rejilla de cada área: el modelo para mirar fotos y el perfil para dibujar. */
  const EXTRA: Partial<Record<AreaId, ReactNode>> = {
    ver: (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Pill small label="Automático" primary={settings.visionModelId === null} onPress={() => settings.setVisionModelId(null)} />
        {seers.map((m) => (
          <Pill key={m.id} small icon="image" label={m.name} primary={settings.visionModelId === m.id} onPress={() => settings.setVisionModelId(m.id)} />
        ))}
      </View>
    ),
    dibujar: drawers.length ? (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {drawers.map((p) => (
          <Pill key={p.id} small icon="image" label={p.label} primary={drawer?.id === p.id} onPress={() => settings.setImageProfileId(p.id)} />
        ))}
        <Pill small icon="sliders" label={settings.imageFast ? 'Rápido: 4 pasos (activado)' : 'Rápido: 4 pasos'} primary={settings.imageFast} onPress={() => settings.setImageFast(!settings.imageFast)} />
        {drawers.some((p) => p.fastDecode) && !available(taesd.file) ? (
          <Pill
            small
            icon="down"
            label={downloads.active[TAESD_ID] ? 'Descargando el final rápido…' : `Descargar «final rápido» (${sizeText(taesd)})`}
            primary={false}
            onPress={() => void downloadModel(TAESD_ID).then(refresh)}
          />
        ) : null}
      </View>
    ) : undefined,
  };

  const row = (m: LocalModel, i: number, mine = false) => {
    const modes = modesOf(m.id);
    const usable = canChat(m);
    const specs = (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
        {usable ? (
          <>
            <Chip soft label={m.quant} />
            <Chip soft label={sizeText(m)} />
            <Chip soft label={`≈${estimateRamGiB(m, m.defaultCtx).toFixed(1).replace('.', ',')} GB RAM`} />
            {m.cloud ? null : <Chip soft label={`${{ comodo: '✓', justo: '⚠', no: '⛔', desconocido: '·' }[ramFit(estimateRamGiB(m, m.defaultCtx), deviceRamGiB).level]} ${ramFit(estimateRamGiB(m, m.defaultCtx), deviceRamGiB).label}`} />}
          </>
        ) : (
          <Chip soft label={`${m.quant} · ${sizeText(m)}`} />
        )}
        {modes.map((mode) => <Chip key={mode} soft label={mode} />)}
      </View>
    );
    return (
      <Item
        key={m.id}
        first={i === 0}
        icon="chip"
        tile={<ModelTile id={`${m.id} ${m.name} ${m.file}`} />}
        title={m.name}
        subtitle={m.role || undefined}
        {...(usable && !isImageModel(m)
          ? { onPress: () => settings.setModelOverride(m.id === active ? null : m.id) }
          : isImageModel(m)
            ? { onPress: () => settings.setVisionModelId(settings.visionModelId === m.id ? null : m.id) }
            : drawers.some((p) => p.modelId === m.id)
              ? { onPress: () => settings.setImageProfileId(drawers.find((p) => p.modelId === m.id)!.id) }
              : {})}
        end={
          isImageModel(m) && settings.visionModelId === m.id ? (
            <PlasmaTag>Para imágenes</PlasmaTag>
          ) : drawer?.modelId === m.id ? (
            <PlasmaTag>Para dibujar</PlasmaTag>
          ) : m.id === active && isHere(m) ? (
            <PlasmaTag>Activo</PlasmaTag>
          ) : (
            <T size={13} tone="muted">
              {mine ? 'Tocar para usar' : m.optional ? 'Opcional' : 'Se descarga aquí'}
            </T>
          )
        }
      >
        {specs}
        {mmproj(m)}
        {mine ? null : versions(m)}
      </Item>
    );
  };

  const installed = LOCAL_MODELS.filter((m) => available(m.file));
  const totalGB = installed.reduce((n, m) => n + sizeGB(m), 0);
  const q = filter.trim().toLowerCase();
  const matchesFilter = (m: LocalModel) => !q || m.name.toLowerCase().includes(q) || m.quant.toLowerCase().includes(q) || m.file.toLowerCase().includes(q);
  /** Está en el teléfono él o su versión sin restricciones. */
  const isHere = (m: LocalModel) => available(m.file) || installed.some((x) => x.id === `${m.id}-libre`);
  // Catálogo estilo OpenRouter (P036): los GGUF por área, con los descargados y los que la app sabe bajar.
  const candidatosDeAreas = new Set(AREAS.flatMap((a) => a.candidatos));
  // P116: Ver y Crear imágenes decían «0 modelos» aunque recomendaban uno: los opcionales que son candidatos de un área también se listan.
  const pool = LOCAL_MODELS.filter((m) => !m.cloud && !m.localAgent && !m.id.endsWith('-libre')).filter((m) => isHere(m) || (DOWNLOADS[m.id] && (!m.optional || candidatosDeAreas.has(m.id))));
  const byArea = new Map<AreaId, LocalModel[]>(AREAS.map((a) => [a.id, []]));
  for (const m of pool) {
    const a = areaDe(m, isImageModel);
    if (a) byArea.get(a)!.push(m);
  }
  const [tab, setTab] = useState<AreaId>('conversar');
  const tabsRef = useRef<ScrollViewInstance>(null);
  const tabX = useRef<Record<string, number>>({});
  const [openCard, setOpenCard] = useState<string | null>(null);
  const area = areaPorId(tab);
  const best = area.candidatos.length ? recomendado(area, deviceRamGiB) : undefined;
  const bestModel = best ? LOCAL_MODELS.find((m) => m.id === best) : undefined;
  // P116: si ninguno cabe bien, no se marca ⭐ «mejor para ti» (contradecía a su tarjeta «No cabe bien»); se dice cuál es el más liviano.
  const bestCabe = !!bestModel && cabe(bestModel, area, deviceRamGiB);
  const cards = ordenarPorEquipo(area, byArea.get(tab) ?? [], deviceRamGiB)
    .sort((a, b) => Number(b.id === best) - Number(a.id === best))
    .filter(matchesFilter);
  const columns = settings.uiFontScale > 1.15 ? 1 : 2;
  const rows: LocalModel[][] = [];
  for (let i = 0; i < cards.length; i += columns) rows.push(cards.slice(i, i + columns));
  const opened = cards.find((m) => m.id === openCard);
  const light = settings.scheme === 'light';
  const FIT_COLOR = { comodo: light ? '#1A7F37' : '#3FB950', justo: light ? '#9A6700' : '#D29922', no: pal.error, desconocido: pal.muted };

  const card = (m: LocalModel) => {
    const fit = holgura(m, area, deviceRamGiB);
    const here = isHere(m);
    // P116: «En uso» solo si el archivo está en el teléfono (antes salía también con un modelo sin descargar).
    const inUse = here && (m.id === active || settings.visionModelId === m.id || drawer?.modelId === m.id);
    const on = openCard === m.id;
    return (
      <Pressable
        key={m.id}
        onPress={() => setOpenCard(on ? null : m.id)}
        accessibilityRole="button"
        accessibilityState={{ expanded: on }}
        accessibilityLabel={`${m.name}, ${sizeText(m)}, ${fit.label}${m.id === best ? ', el mejor para tu teléfono' : ''}${here ? ', en el teléfono' : ''}`}
        style={{ flex: 1, minWidth: 0, borderRadius: 18, borderWidth: on ? 1.5 : 1, borderColor: on ? pal.ink : pal.line, backgroundColor: pal.surface, padding: 12, gap: 6 }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 6 }}>
          <ModelTile id={`${m.id} ${m.name} ${m.file}`} size={34} on={inUse} />
          <View style={{ alignItems: 'flex-end', gap: 2, flexShrink: 1 }}>
            {m.id === best && bestCabe ? <T size={11} weight="semibold" style={{ color: pal.ink }}>⭐ Mejor para ti</T> : null}
            {inUse ? <T size={11} weight="semibold">● En uso</T> : here ? <T size={11} tone="muted">✓ Descargado</T> : null}
          </View>
        </View>
        <T weight="semibold" size={15} numberOfLines={1}>{m.name}</T>
        <T size={12} tone="muted" numberOfLines={1}>{m.file.replace(/\.gguf$/i, '')}</T>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 8 }}>
          <T size={18} weight="bold">{sizeText(m)}</T>
          <T size={12} weight="semibold" style={{ color: FIT_COLOR[fit.level] }}>{fit.label}</T>
        </View>
      </Pressable>
    );
  };

  return (
    <Screen tabs>
      <BackHeader title="Modelos" subtitle={installed.length ? `${installed.length} en tu teléfono · ${totalGB.toFixed(1).replace('.', ',')} GB` : undefined} />
      <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
        <SearchBar value={filter} onChangeText={setFilter} placeholder="Buscar modelos" />
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 40 }}>
        {downloads.error ? (
          <T size={13} tone="muted">
            No se pudo descargar: {downloads.error} Tócala otra vez para continuar donde iba.
          </T>
        ) : null}

        {/* P097: «En uso»: el modelo activo, si cabe en la RAM y lo que hay en el teléfono. */}
        {(() => {
          const am = modelById(active);
          const local = !am.cloud && !am.localAgent && available(am.file);
          const ramUse = local && deviceRamGiB ? estimateRamGiB(am, am.defaultCtx) : null;
          const pct = ramUse && deviceRamGiB ? (100 * ramUse) / deviceRamGiB : null;
          const resumen = `${installed.length} ${installed.length === 1 ? 'modelo' : 'modelos'} · ${totalGB.toFixed(1).replace('.', ',')} GB en disco${deviceRamGiB ? ` · ${deviceRamGiB.toFixed(1).replace('.', ',')} GB de RAM` : ''}`;
          if (!installed.length && !am.cloud && !am.localAgent) {
            return (
              <Glass raised style={{ borderRadius: 26, padding: 18, gap: 8 }}>
                <T size={11} weight="bold" tone="muted" style={{ letterSpacing: 1.4 }}>SIN MODELOS INSTALADOS</T>
                <T size={13} tone="muted" maxScale={1.3}>Descarga uno de las pestañas de abajo (el marcado con ⭐ es el mejor para tu teléfono) o de Hugging Face.</T>
                {bestModel && DOWNLOADS[bestModel.id] && !downloads.active[bestModel.id] ? (
                  <View style={{ alignSelf: 'flex-start' }}>
                    <Pill small primary label={`Descargar ${bestModel.name} (${sizeText(bestModel)})`} icon="down" onPress={() => void downloadModel(bestModel.id).then(refresh)} />
                  </View>
                ) : null}
              </Glass>
            );
          }
          return (
            <Glass raised style={{ borderRadius: 26, padding: 18, gap: 6 }}>
              <T size={11} weight="bold" tone="muted" style={{ letterSpacing: 1.4 }}>EN USO</T>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                <View style={{ flex: 1, gap: 3 }}>
                  <T size={20} weight="bold" numberOfLines={2} maxScale={1.3}>{am.name}</T>
                  <T size={12} tone="muted" maxScale={1.3}>
                    {am.cloud ? 'En la nube: los mensajes salen del teléfono' : am.localAgent ? 'Agente en tu teléfono' : `${sizeText(am)}${ramUse ? ` · usa ~${ramUse.toFixed(1).replace('.', ',')} GB de RAM` : ''}`}
                  </T>
                  {am.id === best && bestCabe ? <T size={12} weight="semibold">⭐ Mejor para ti</T> : null}
                </View>
                {pct !== null ? <AnilloMeta limite percent={pct} size={62} stroke={7} label={`${Math.round(pct)} %`} /> : null}
              </View>
              <T size={11} tone="muted" maxScale={1.3}>{resumen}</T>
            </Glass>
          );
        })()}
        <ScrollView ref={tabsRef} horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6, flexGrow: 0 }} contentContainerStyle={{ gap: 4, borderBottomWidth: 1, borderBottomColor: pal.line }}>
          {AREAS.map((a) => {
            const on = a.id === tab;
            const n = (byArea.get(a.id) ?? []).length;
            return (
              <Pressable
                key={a.id}
                onLayout={(e) => { tabX.current[a.id] = e.nativeEvent.layout.x; }}
                onPress={() => { setTab(a.id); setOpenCard(null); tabsRef.current?.scrollTo({ x: Math.max(0, (tabX.current[a.id] ?? 0) - 24), animated: true }); }}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={{ paddingHorizontal: 10, paddingVertical: 10, minHeight: 48, justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: on ? pal.ink : 'transparent' }}
              >
                <T size={14} weight={on ? 'semibold' : 'regular'} style={{ color: on ? pal.ink : pal.muted }}>
                  {`${a.emoji} ${a.etiqueta}  ${n}`}
                </T>
              </Pressable>
            );
          })}
        </ScrollView>
        {area.nota ? <T size={12} tone="muted">{area.nota}</T> : null}
        {bestModel ? (
          <T size={12}>
            {bestCabe
              ? `⭐ Lo mejor para tu ${deviceRamGiB ? `teléfono (${deviceRamGiB.toFixed(1).replace('.', ',')} GB de RAM)` : 'equipo'}: ${bestModel.name}${isHere(bestModel) ? '. Ya está descargado y se usa por defecto.' : installed.length ? '. Aún no está descargado: tócalo para bajarlo; mientras, se usa el mejor de los que tienes.' : '. Aún no está descargado: tócalo para bajarlo.'}`
              : `Ninguno de esta área cabe bien en tu teléfono${deviceRamGiB ? ` (${deviceRamGiB.toFixed(1).replace('.', ',')} GB de RAM)` : ''}. El más liviano es ${bestModel.name}; puede ir lento o cerrar la app.`}
          </T>
        ) : null}
        {EXTRA[tab]}
        {cards.length === 0 ? (
          <T size={13} tone="muted">{q ? 'Ningún modelo de esta área coincide con la búsqueda.' : 'No hay modelos de esta área todavía.'}</T>
        ) : null}
        <View style={{ gap: 10 }}>
          {rows.map((r) => (
            <View key={r.map((m) => m.id).join()} style={{ flexDirection: 'row', gap: 10 }}>
              {r.map(card)}
              {r.length < columns ? <View style={{ flex: 1 }} /> : null}
            </View>
          ))}
        </View>
        {opened && !opened.cloud ? (
          <T size={12} tone="muted">
            {`Memoria: necesita ≈${estimateRamGiB(opened, opened.defaultCtx, !!area.vision).toFixed(1).replace('.', ',')} GB de RAM${deviceRamGiB ? ` y tu equipo tiene ${deviceRamGiB.toFixed(1).replace('.', ',')} GB` : ''}. «Cabe cómodo» es usar hasta el 40 % de la RAM; «Cabe justo», hasta el 62 %; más de eso «No cabe bien» porque el sistema y la app también necesitan memoria y Android puede cerrarla.`}
          </T>
        ) : null}
        {opened ? <Group>{row(opened, 0, !DOWNLOADS[opened.id])}</Group> : null}

        <Especialidades />

        <SectionLabel>{`Hugging Face${deviceRamGiB ? ` · para tu teléfono (${deviceRamGiB.toFixed(1).replace('.', ',')} GB RAM)` : ''}`}</SectionLabel>
        {hfBusy && !hfModels ? <Spinner style={{ marginVertical: 12 }} /> : null}
        {hfModels
          ? ([
              { kind: 'chat' as const, title: '💬 Para conversar', note: 'Modelos de texto: responden preguntas y escriben.' },
              { kind: 'vision' as const, title: '👁️ Para ver imágenes', note: 'Leen fotos y capturas. Se baja también su complemento de visión.' },
            ]).map((cat) => {
              const list = hfModels[cat.kind].filter((f) => !installed.some((m) => m.file.includes(f.id.split('/').pop()!)));
              return list.length ? (
                <View key={cat.kind} style={{ gap: 8 }}>
                  <SectionLabel>{cat.title}</SectionLabel>
                  <T size={12} tone="muted">{cat.note}</T>
                  <Group>
                    {list.map((f) => {
                      const d = hfDetail?.id === f.id ? hfDetail : null;
                      const expanded = hfDetail?.id === f.id;
                      return (
                        <Collapsible
                          key={`${cat.kind}-${f.id}`}
                          title={f.id.split('/').pop()!}
                          detail={`${f.id.split('/')[0]} · ${paramsText(f.params)} · ≈${gigabytes(estimateGB(f.params) * 1e9)} · ${(f.downloads / 1000).toFixed(0)}K desc.`}
                          tile={<ModelTile id={`hf-${cat.kind}-${f.id}`} />}
                          open={expanded}
                          onToggle={() => void openHf(f, cat.kind)}
                        >
                          <T size={12} tone="muted">{f.id.split('/')[0]}</T>
                          {d && !d.model && !d.none ? <Spinner style={{ alignSelf: 'flex-start', marginVertical: 4 }} /> : null}
                          {d?.none ? <T size={12} tone="muted">Sin archivo Q4_K_M verificado disponible.</T> : null}
                          {d?.model ? (
                            <View style={{ gap: 8, marginTop: 4 }}>
                              <T size={12}>{`${d.model.name} · ${gigabytes(d.model.bytes)}${d.mmproj ? ` + visión ${gigabytes(d.mmproj.bytes)}` : ''}`}</T>
                              <Pill small primary label="Descargar" onPress={() => downloadHf(f, d)} />
                            </View>
                          ) : null}
                        </Collapsible>
                      );
                    })}
                  </Group>
                </View>
              ) : null;
            })
          : null}
        <Group>
          <Item first icon="globe" title="Buscar más en Hugging Face" subtitle="Para crear imágenes, audio, sin restricciones y por nombre" onPress={() => router.push('/modelos-hf')} />
        </Group>

        <SectionLabel>Archivos del teléfono</SectionLabel>
        <Group>
          <Item
            first
            icon="folder"
            title={settings.modelAccess === 'all' ? 'Acceso a todos los archivos: sí' : 'Acceso a todos los archivos: no'}
            subtitle="No cambia qué modelos se usan (solo los bajados aquí). Sirve para que la terminal, Torrents y Finanzas vean tus carpetas, como Descargas."
            onPress={() => {
              if (settings.modelAccess === 'all') settings.setModelAccess('app');
              else {
                settings.setModelAccess('all');
                if (!granted) requestAllFilesAccess();
              }
            }}
            end={settings.modelAccess === 'all' ? <PlasmaTag>{granted ? 'Activo' : 'Falta el permiso'}</PlasmaTag> : undefined}
          />
        </Group>
      </ScrollView>
    </Screen>
  );
}

/** Lo que hace cada modo, con los nombres de la tabla de especialidades (P036 C). */
const PAPEL: Partial<Record<ModeId, string>> = {
  general: 'Conversación del día a día',
  plan: 'Arquitecto: planifica y diseña',
  build: 'Construye proyectos completos',
  code: 'Programador principal',
  debug: 'Depuración: diagnóstico y correcciones',
  research: 'Investiga y resume fuentes',
  automation: 'Tareas y scripts repetibles',
};

/**
 * Un modelo por especialidad (P036 C, aprobado en P038): cada modo del chat puede usar un modelo elegido (del teléfono, de tu PC o de
 * la nube). Sin elegir, el mejor de su área que cabe en el teléfono. Elegir un modelo a mano en el chat sigue mandando sobre esto.
 */
function Especialidades() {
  const settings = useSettings();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ModeId | null>(null);
  const here = (m: LocalModel) => locateModel(m.file) !== null;
  const options = (mode: ModeId): WheelOption[] => [
    { id: 'auto', label: `Automático · ${modelForMode(mode).name}`, hint: 'El mejor de su área para tu teléfono' },
    ...LOCAL_MODELS.filter((m) => canChat(m) && !isImageModel(m) && here(m)).map((m) => ({ id: m.id, label: m.name, hint: `En el teléfono · ${sizeText(m)}` })),
    ...CLOUD_MODELS.map((m) => ({ id: m.id, label: m.name, hint: m.role })),
  ];
  return (
    <View style={{ gap: 8 }}>
      <Pressable onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, marginLeft: 6 }}>
        <T size={16}>🎯</T>
        <T weight="semibold" size={14} style={{ flex: 1 }}>Modelo por especialidad</T>
        <T size={12} tone="muted">{`${Object.keys(settings.modeloPorModo).length} elegidos ${open ? '▾' : '▸'}`}</T>
      </Pressable>
      {open ? (
        <>
          <T size={12} tone="muted">Cada modo del chat usa su modelo. «Automático» elige el mejor de su área que cabe en tu teléfono. Si eliges un modelo a mano en el chat, ese manda.</T>
          <Group>
            {MODES.map((mode, i) => {
              const chosen = settings.modeloPorModo[mode.id];
              const name = chosen ? modelById(chosen).name : `Automático · ${modelForMode(mode.id).name}`;
              return (
                <View key={mode.id}>
                  <Item
                    first={i === 0}
                    icon={mode.icon}
                    title={mode.label}
                    subtitle={`${PAPEL[mode.id] ?? mode.hint} · ${name}`}
                    onPress={() => setEditing((e) => (e === mode.id ? null : mode.id))}
                    end={chosen ? <PlasmaTag>Elegido</PlasmaTag> : undefined}
                  />
                  {editing === mode.id ? (
                    <View style={{ paddingHorizontal: 12, paddingBottom: 12 }}>
                      <ModelWheelPicker
                        title={mode.label}
                        options={options(mode.id)}
                        value={chosen ?? 'auto'}
                        onChange={(id) => settings.setModeloPorModo(mode.id, id === 'auto' ? null : id)}
                      />
                    </View>
                  ) : null}
                </View>
              );
            })}
          </Group>
        </>
      ) : null}
    </View>
  );
}
