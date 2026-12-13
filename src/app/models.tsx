import { router } from 'expo-router';
import { useToast } from 'heroui-native';
import { ModelTile } from '@/components/model-tile';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { AppState, Pressable, ScrollView, View } from 'react-native';
import { Icon } from '@/components/icons';
import { Card, Collapsible, Group, Item, PlasmaTag, ProgressBar, SectionLabel } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { MODES } from '@/data/agents';
import { DOWNLOADS } from '@/data/downloads';
import { LOCAL_MODELS, canChat, estimateRamGiB, sizeGB, sizeText, type LocalModel } from '@/data/models';
import { errorSummary } from '@/lib/log';
import { SHARED_MODELS_DIR } from '@/lib/model-files';
import { importGguf } from '@/lib/model-import';
import { TAESD_ID, availableProfiles, chosenProfile } from '@/lib/imagegen';
import { locateMmproj, locateModel } from '@/lib/native';
import { isImageModel } from '@/lib/vision';
import { Pill } from '@/components/premium';
import { downloadMmproj, downloadModel, mmprojDownloadId, stopDownload, useDownloads } from '@/store/downloads';
import { activeModelId, useSettings } from '@/store/settings';
import { hasAllFilesAccess, requestAllFilesAccess } from '@pyrohorns/llama';
import { Directory } from 'expo-file-system';
import { Alert } from '@/components/dialog';
import { treeUriToPath } from '@/lib/model-files';
import { scanUserModels } from '@/lib/user-models';

export default function Models() {
  const { toast } = useToast();
  const settings = useSettings();
  const active = activeModelId(settings);
  const totalGB = LOCAL_MODELS.reduce((n, m) => n + sizeGB(m), 0);
  const [version, setVersion] = useState(0);
  const [importing, setImporting] = useState(false);
  const refresh = useCallback(() => {
    scanUserModels();
    setVersion((v) => v + 1);
  }, []);
  useEffect(refresh, [refresh]);
  /** Cualquier carpeta del teléfono: los .gguf que dejes ahí aparecen solos. */
  const chooseFolder = async () => {
    if (!hasAllFilesAccess()) {
      Alert.alert('Falta un permiso', 'Para abrir modelos desde tu carpeta sin copiarlos, activa «Acceso a todos los archivos» y vuelve a tocar.', [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Conceder', onPress: () => requestAllFilesAccess() },
      ]);
      return;
    }
    let uri: string;
    try {
      uri = (await Directory.pickDirectoryAsync()).uri;
    } catch {
      return;
    }
    const path = treeUriToPath(uri);
    if (!path) return Alert.alert('Esa carpeta no sirve', 'Elige una del almacenamiento del teléfono o de la tarjeta (no de la nube).');
    useSettings.getState().setModelsFolder(path);
    useSettings.getState().setModelAccess('all');
    refresh();
    const own = scanUserModels();
    const known = LOCAL_MODELS.filter((m) => !m.id.startsWith('gguf:') && locateModel(m.file)?.startsWith(`${path}/`)).length;
    Alert.alert('Carpeta elegida', `${path}\n\n${known + own} modelos encontrados ahí${own ? ` (${own} que no estaban en la lista)` : ''}.`);
  };
  const granted = hasAllFilesAccess();
  const available = (file: string) => locateModel(file) !== null;
  void version; // fuerza a releer disponibilidad y permiso tras importar o volver de Ajustes del sistema

  // Al volver de la pantalla del sistema donde se concede el permiso, se vuelve a comprobar.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  const runImport = async () => {
    if (importing) return;
    setImporting(true);
    try {
      const r = await importGguf();
      if (r.status === 'done') {
        toast.show({ variant: 'success', label: 'Modelo importado', description: `${r.name} · ${(r.bytes / 1e9).toFixed(2)} GB` });
      } else if (r.status === 'unknown') {
        toast.show({
          variant: 'danger',
          label: 'No es un modelo conocido',
          description: `«${r.name}» no coincide con ningún GGUF de la lista (ni por nombre ni por tamaño).`,
        });
      }
    } catch (e) {
      toast.show({ variant: 'danger', label: 'No se pudo importar', description: errorSummary(e) });
    } finally {
      setImporting(false);
      refresh();
    }
  };

  const modesOf = (id: string) => MODES.filter((m) => m.modelId === id).map((m) => m.label);

  const downloads = useDownloads();
  // Las versiones sin restricciones van dentro de su modelo, no en filas aparte.
  const listed = LOCAL_MODELS.filter((m) => !m.id.endsWith('-libre'));

  /** Estado y botón de descarga de un modelo (P44). */
  const download = (m: LocalModel) => {
    const current = downloads.active?.id === m.id ? downloads.active : null;
    if (current) {
      const share = current.total ? current.done / current.total : 0;
      return (
        <View style={{ gap: 2 }}>
          <ProgressBar value={share} />
          <Pressable onPress={stopDownload} accessibilityRole="button" style={{ paddingVertical: 6 }}>
            <T size={12} tone="ink" weight="semibold">
              {current.checking ? 'Comprobando la huella…' : `${Math.floor(share * 100)} % de ${sizeText(m)} · tocar para detener`}
            </T>
          </Pressable>
        </View>
      );
    }
    if (available(m.file)) {
      return downloads.unverified.includes(m.id) ? (
        <T size={12} tone="muted">
          No verificado: la huella no coincide con la esperada.
        </T>
      ) : null;
    }
    if (!DOWNLOADS[m.id]) return null;
    return (
      <Pressable
        onPress={() => void downloadModel(m.id).then(refresh)}
        disabled={!!downloads.active}
        accessibilityRole="button"
        accessibilityLabel={`Descargar ${m.name}`}
        style={{ paddingVertical: 6, opacity: downloads.active ? 0.4 : 1 }}
      >
        <T size={13} tone="ink" weight="semibold">
          Descargar ({sizeText(m)})
        </T>
      </Pressable>
    );
  };

  /** Complemento de visión: se descarga aquí mismo, con progreso y huella. */
  const mmproj = (m: LocalModel) => {
    if (!m.mmproj) return null;
    const id = mmprojDownloadId(m);
    const current = downloads.active?.id === id ? downloads.active : null;
    const share = current?.total ? current.done / current.total : 0;
    const here = !current && locateMmproj(m) !== null;
    return (
      <View style={{ paddingTop: 8, gap: 2 }}>
        {current ? (
          <>
            <ProgressBar value={share} />
            <Pressable onPress={stopDownload} accessibilityRole="button" style={{ paddingVertical: 6 }}>
              <T size={12} tone="ink" weight="semibold">
                {current.checking ? 'Comprobando la huella…' : `Complemento: ${Math.floor(share * 100)} % de ${m.mmproj.sizeMB} MB · tocar para detener`}
              </T>
            </Pressable>
          </>
        ) : here ? (
          <T size={12} tone="muted">
            {downloads.unverified.includes(id) ? 'Complemento de visión: no verificado (la huella no coincide).' : 'Complemento de visión en el teléfono ✓'}
          </T>
        ) : (
          <Pressable
            onPress={() => void downloadMmproj(m).then(refresh)}
            disabled={!!downloads.active}
            accessibilityRole="button"
            accessibilityLabel={`Descargar el complemento de visión de ${m.name}`}
            style={{ paddingVertical: 6, opacity: downloads.active ? 0.4 : 1 }}
          >
            <T size={13} tone="ink" weight="semibold">
              Descargar complemento de visión ({m.mmproj.sizeMB} MB)
            </T>
          </Pressable>
        )}
        <T size={11} tone="muted">
          {m.mmproj.note}
        </T>
      </View>
    );
  };

  const [openMenu, setOpenMenu] = useState<string | null>(null);

  /** Una versión del modelo en su menú desplegable: estado, descarga y uso. */
  const version_ = (title: string, v: LocalModel) => {
    const here = available(v.file);
    const downloading = downloads.active?.id === v.id;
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
          <Pressable onPress={() => settings.setModelOverride(v.id === active ? null : v.id)} accessibilityRole="button" style={{ paddingVertical: 6 }}>
            <T size={13} tone="ink" weight="semibold">
              {v.id === active ? 'En uso · tocar para quitar' : 'Usar esta versión'}
            </T>
          </Pressable>
        ) : null}
        {!here && !DOWNLOADS[v.id] ? (
          <T size={12} tone="muted">
            Sin descarga desde la app: impórtalo.
          </T>
        ) : null}
      </Collapsible>
    );
  };

  /** Original y, si existe, sin restricciones (publicada por terceros). */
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
  // Para mirar fotos: los de imágenes y, si ya tiene su complemento, cualquier otro (Nemotron Bolt: sin comprobar).
  const seers = [...imageModels.filter((m) => m.mmproj), ...listed.filter((m) => m.mmproj && !isImageModel(m) && locateMmproj(m) !== null)];
  const drawers = availableProfiles((id) => available(LOCAL_MODELS.find((m) => m.id === id)!.file));
  const drawer = chosenProfile(drawers, settings.imageProfileId);
  const taesd = LOCAL_MODELS.find((m) => m.id === TAESD_ID)!;
  const SECTIONS: { title: string; note?: string; models: LocalModel[]; extra?: ReactNode }[] = [
    { title: 'Chat (texto)', models: listed.filter((m) => (m.kind ?? 'chat') === 'chat' && !isImageModel(m)) },
    {
      title: 'Imágenes',
      note: 'Miran las fotos que adjuntas (botón de imagen del chat, Archivos o «Compartir»); el chat sigue con su modelo. Cada uno necesita su complemento de visión (mmproj) junto al modelo. Los modelos de este tipo se ponen aquí solos.',
      models: imageModels,
      extra: (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Pill small label="Automático" primary={settings.visionModelId === null} onPress={() => settings.setVisionModelId(null)} />
          {seers.map((m) => (
            <Pill key={m.id} small icon="image" label={m.name} primary={settings.visionModelId === m.id} onPress={() => settings.setVisionModelId(m.id)} />
          ))}
        </View>
      ),
    },
    {
      title: 'Generar imágenes',
      note: 'Crean una imagen a partir de una descripción («@dibuja…», «genera una imagen de…»). Tardan minutos y calientan el teléfono.',
      models: listed.filter((m) => m.kind === 'imagegen'),
      extra: drawers.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {drawers.map((p) => (
            <Pill key={p.id} small icon="image" label={p.label} primary={drawer?.id === p.id} onPress={() => settings.setImageProfileId(p.id)} />
          ))}
          <Pill small icon="sliders" label={settings.imageFast ? 'Rápido: 4 pasos (activado)' : 'Rápido: 4 pasos'} primary={settings.imageFast} onPress={() => settings.setImageFast(!settings.imageFast)} />
          {drawers.some((p) => p.fastDecode) && !available(taesd.file) ? (
            <Pill
              small
              icon="down"
              label={downloads.active?.id === TAESD_ID ? 'Descargando el final rápido…' : `Descargar «final rápido» (${sizeText(taesd)})`}
              primary={false}
              onPress={() => void downloadModel(TAESD_ID).then(refresh)}
            />
          ) : null}
        </View>
      ) : undefined,
    },
    {
      title: 'Complementos (no se usan solos)',
      note: 'Ayudantes de otros modelos; no conversan ni generan imágenes.',
      models: listed.filter((m) => m.kind === 'aux'),
    },
  ];

  const row = (m: LocalModel, i: number) => {
    const modes = modesOf(m.id);
    const usable = canChat(m);
    return (
      <Item
        key={m.id}
        first={i === 0}
        icon="chip"
        tile={<ModelTile id={`${m.id} ${m.name} ${m.file}`} />}
        title={m.name}
        subtitle={[
          usable
            ? `${m.quant} · ${sizeText(m)} · ≈ ${estimateRamGiB(m, m.defaultCtx).toFixed(1)} GB de RAM con ${m.defaultCtx / 1024}K`
            : `${m.quant} · ${sizeText(m)}`,
          m.role,
          ...(modes.length ? [`Modos: ${modes.join(', ')}`] : []),
        ].join('\n')}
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
          ) : m.id === active ? (
            <PlasmaTag>Activo</PlasmaTag>
          ) : (
            <T size={13} tone="muted">
              {available(m.file) ? 'Disponible' : m.optional ? 'Opcional · falta' : 'Falta'}
            </T>
          )
        }
      >
        {mmproj(m)}
        {versions(m)}
      </Item>
    );
  };

  return (
    <Screen>
      <BackHeader title="Modelos GGUF" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 40 }}>
        {downloads.error ? (
          <T size={13} tone="muted">
            No se pudo descargar: {downloads.error} Tócala otra vez para continuar donde iba.
          </T>
        ) : null}
        <T size={12} tone="muted">
          Las descargas vienen de Hugging Face, una a la vez, y siguen con la pantalla apagada.
        </T>
        <Group>
          <Item first icon="globe" title="Explorar Hugging Face" subtitle="Todos los modelos GGUF por categoría, originales o sin restricciones, del más rápido al más lento (Q4_K_M)" onPress={() => router.push('/modelos-hf')} />
        </Group>
        {SECTIONS.map((section) => (
          <View key={section.title} style={{ gap: 8 }}>
            <SectionLabel>{section.title}</SectionLabel>
            {section.note ? (
              <T size={12} tone="muted">
                {section.note}
              </T>
            ) : null}
            {section.extra}
            <Group>{section.models.map(row)}</Group>
          </View>
        ))}
        <T size={12} tone="muted">
          Tocar un modelo lo fija a mano (Avanzado); tocar el activo vuelve al modelo automático del modo.
        </T>
        <SectionLabel>Acceso a los modelos</SectionLabel>
        <Group>
          <Item
            first
            icon="lock"
            title="Carpeta de la app"
            subtitle="Sin permisos. Importas cada .gguf con el selector y se copia a la app (ocupa ese espacio otra vez)."
            onPress={() => settings.setModelAccess('app')}
            end={settings.modelAccess === 'app' ? <PlasmaTag>Elegido</PlasmaTag> : undefined}
          />
          <Item
            icon="folder"
            title="Todo el almacenamiento"
            subtitle={`Abre los .gguf directo desde ${SHARED_MODELS_DIR} y su carpeta GGUF, sin copiarlos. Pide el permiso «Acceso a todos los archivos».`}
            onPress={() => settings.setModelAccess('all')}
            end={settings.modelAccess === 'all' ? <PlasmaTag>Elegido</PlasmaTag> : undefined}
          />
          <Item
            icon="folder"
            title="Elegir mi carpeta de modelos"
            subtitle={settings.modelsFolder ? `${settings.modelsFolder} · todo .gguf que dejes ahí aparece solo` : 'Cualquier carpeta del teléfono: todo .gguf que dejes ahí aparece solo, aunque lo hayas bajado fuera de la app.'}
            onPress={() => void chooseFolder()}
          />
          {settings.modelsFolder ? (
            <Item
              icon="close"
              title="Quitar mi carpeta"
              onPress={() => {
                settings.setModelsFolder(null);
                refresh();
              }}
            />
          ) : null}
          {settings.modelAccess === 'all' ? (
            <Item
              icon="check"
              title={granted ? 'Permiso concedido' : 'Conceder acceso a todos los archivos'}
              subtitle={granted ? 'La app puede leer la carpeta del proyecto.' : 'Se abre la pantalla de Android: activa «Permitir acceso para administrar todos los archivos».'}
              onPress={granted ? undefined : () => requestAllFilesAccess()}
            />
          ) : null}
        </Group>
        <T size={12} tone="muted">
          Por defecto, la carpeta de la app (sin permisos). Con «Todo el almacenamiento» también se leen los modelos importados.
        </T>
        <SectionLabel>Almacenamiento</SectionLabel>
        <Group>
          <Item icon="sliders" first title="Espacio en modelos" subtitle={`${totalGB.toFixed(1)} GB en ${LOCAL_MODELS.length} archivos`}>
            <ProgressBar value={totalGB / 60} />
          </Item>
        </Group>
        <T size={12} tone="muted">
          El total cuenta todos los modelos de la lista, estén descargados o no.
        </T>
        <Card center onPress={() => void runImport()}>
          <Icon name="plus" plasma />
          <T weight="semibold" tone="ink">
            {importing ? 'Copiando… no cierres la app' : 'Importar archivo .gguf'}
          </T>
        </Card>
      </ScrollView>
    </Screen>
  );
}
