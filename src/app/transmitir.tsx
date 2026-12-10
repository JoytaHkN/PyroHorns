import { castMirror, type Tv } from '@pyrohorns/llama';
import { useEffect } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Tile3D } from '@/components/icons';
import { Group, Item, SectionLabel } from '@/components/list';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { clock } from '@/lib/cast-plan';
import { errorSummary } from '@/lib/log';
import { mediaType } from '@/lib/media-type';
import { pickDocuments } from '@/lib/pick';
import { useCast } from '@/store/cast';

const fail = (e: unknown) => Alert.alert('No se pudo transmitir', e instanceof Error ? e.message : errorSummary(e));

/** Ver en la tele: duplicar la pantalla, o enviar un video, audio o foto a un televisor de la misma wifi. */
export default function Transmitir() {
  const { tvs, file, busy, playing, status, setFile, search, play, stop, refresh, control } = useCast();

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => void refresh().catch(() => {}), 3000);
    return () => clearInterval(timer);
  }, [playing, refresh]);

  const choose = async () => {
    // Sin copiarlo: se lee directo de donde está mientras la tele lo pide.
    const [picked] = await pickDocuments({ types: ['video/*', 'audio/*', 'image/*', 'application/octet-stream'], copy: false });
    if (!picked) return;
    const mime = mediaType(picked.name) ?? (/^(video|audio|image)\//.test(picked.mime ?? '') ? picked.mime! : null);
    if (!mime) return Alert.alert('Formato no admitido', 'Elige un video, un audio o una foto.');
    setFile({ uri: picked.uri, name: picked.name, mime });
  };
  const send = (tv: Tv) => {
    if (busy) return;
    if (!file) return Alert.alert('Falta el archivo', 'Elige primero qué quieres ver en la tele.');
    void play(tv).catch(fail);
  };
  const act = (action: 'pause' | 'play' | 'seek' | 'volume', value?: number) => void control(action, value).catch(fail);
  const position = status?.position ?? 0;
  const volume = status?.volume ?? -1;

  return (
    <Screen>
      <BackHeader title="Transmitir" subtitle="Tu teléfono en la tele, sin servicios de Google" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
        <SectionLabel>Toda la pantalla</SectionLabel>
        <Group>
          <Item
            first
            icon="remote"
            tile={<Tile3D emoji="🪞" size={38} />}
            title="Duplicar la pantalla"
            subtitle="Abre la pantalla inalámbrica de Android: se ve la app entera en la tele"
            onPress={() => {
              if (!castMirror()) Alert.alert('No disponible', 'Búscalo en Ajustes → Conexión de dispositivos → Proyección inalámbrica.');
            }}
          />
        </Group>
        <SectionLabel>Un video, audio o foto</SectionLabel>
        <Group>
          <Item first icon="folder" tile={<Tile3D emoji="🎞️" size={38} />} title={file ? file.name : 'Elegir archivo'} subtitle={file ? 'Toca para cambiarlo' : 'De tu galería, descargas o nube'} onPress={() => void choose().catch(fail)} />
          <Item icon="search" tile={<Tile3D emoji="📡" size={38} />} title={tvs ? 'Buscar otra vez' : 'Buscar televisores'} subtitle="DLNA y Chromecast en la misma wifi" onPress={() => (busy ? undefined : void search().catch(fail))} />
        </Group>
        {busy ? (
          <Glass style={{ borderRadius: 18, padding: 14, gap: 10 }}>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <ActivityIndicator />
              <T size={13} style={{ flex: 1 }}>{busy}</T>
            </View>
          </Glass>
        ) : null}
        {playing ? (
          <Glass raised fire style={{ borderRadius: 22, padding: 16, gap: 10 }}>
            <T weight="semibold">{`En ${playing.tv.name}`}</T>
            <T size={13} numberOfLines={1}>{playing.title}</T>
            {playing.silent ? (
              <T size={13} tone="muted">La tele aceptó la orden pero aún no pide el archivo: acepta el aviso en la tele si sale uno y, si tienes la VPN encendida, apágala.</T>
            ) : status?.duration ? (
              <T size={13} tone="muted">{`${clock(position)} / ${clock(status.duration)}${status.state === 'paused' ? ' · en pausa' : status.state === 'buffering' ? ' · cargando' : ''}`}</T>
            ) : (
              <T size={13} tone="muted">Deja el teléfono en la misma wifi: es él quien envía el archivo.</T>
            )}
            {playing.image ? null : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Pill small label="−10 s" onPress={() => act('seek', Math.max(0, position - 10))} />
                <Pill small primary label={status?.state === 'paused' ? 'Seguir' : 'Pausa'} onPress={() => act(status?.state === 'paused' ? 'play' : 'pause')} />
                <Pill small label="+30 s" onPress={() => act('seek', position + 30)} />
                {volume >= 0 ? (
                  <>
                    <Pill small label="Vol −" onPress={() => act('volume', Math.max(0, volume - 5))} />
                    <Pill small label={`Vol + (${volume})`} onPress={() => act('volume', Math.min(100, volume + 5))} />
                  </>
                ) : null}
              </View>
            )}
          </Glass>
        ) : null}
        {busy || playing ? (
          <View style={{ flexDirection: 'row' }}>
            <Pill danger label="Detener" icon="stop" onPress={() => void stop().catch(fail)} />
          </View>
        ) : null}
        {tvs ? (
          tvs.length ? (
            <Group>
              {tvs.map((tv, i) => (
                <Item key={`${tv.type}-${tv.host}`} first={i === 0} icon="remote" tile={<Tile3D emoji="📺" size={38} />} title={tv.name} subtitle={tv.type === 'cast' ? 'Chromecast' : 'DLNA'} onPress={() => send(tv)} />
              ))}
            </Group>
          ) : (
            <T size={13} tone="muted">No apareció ningún televisor. Revisa que esté encendido y en la misma wifi (no la de invitados) y busca otra vez.</T>
          )
        ) : null}
        <T size={11} tone="muted">Si la tele no abre un .mkv, se pasa a MP4 sin perder calidad (el audio AC3 o DTS no cabe). Las teles sin DLNA ni Chromecast solo pueden duplicar la pantalla.</T>
      </ScrollView>
    </Screen>
  );
}
