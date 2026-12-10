import { castDiscover, castMirror, castPlay, castStop, type Tv } from '@pyrohorns/llama';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Tile3D } from '@/components/icons';
import { Group, Item, SectionLabel } from '@/components/list';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { diag } from '@/lib/diag-log';
import { errorSummary } from '@/lib/log';
import { mediaType } from '@/lib/media-type';
import { pickDocuments, type PickedDoc } from '@/lib/pick';

/** Ver en la tele: duplicar la pantalla, o enviar un video, audio o foto a un televisor de la misma wifi. */
export default function Transmitir() {
  const [file, setFile] = useState<PickedDoc | null>(null);
  const [tvs, setTvs] = useState<Tv[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const fail = (e: unknown) => Alert.alert('No se pudo transmitir', e instanceof Error ? e.message : errorSummary(e));

  const choose = async () => {
    const [picked] = await pickDocuments({ types: ['video/*', 'audio/*', 'image/*'] });
    if (!picked) return;
    if (!mediaType(picked.name)) return Alert.alert('Formato no admitido', 'Elige un video, un audio o una foto.');
    setFile(picked);
  };
  const search = async () => {
    setBusy('Buscando televisores en tu wifi…');
    try {
      const list = await castDiscover();
      setTvs(list);
      diag('tele', 'buscar', { dlna: list.filter((t) => t.type === 'dlna').length, cast: list.filter((t) => t.type === 'cast').length });
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };
  const play = async (tv: Tv) => {
    if (!file) return Alert.alert('Falta el archivo', 'Elige primero qué quieres ver en la tele.');
    setBusy(`Enviando a ${tv.name}…`);
    try {
      await castPlay(tv, file.uri, mediaType(file.name)!, file.name);
      setPlaying(tv.name);
      diag('tele', 'reproducir', { tipo: tv.type });
    } catch (e) {
      diag('tele', 'fallo', { tipo: tv.type, error: errorSummary(e) });
      fail(e);
    } finally {
      setBusy(null);
    }
  };
  const stop = () => void castStop().then(() => setPlaying(null), fail);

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
          <Item first icon="folder" tile={<Tile3D emoji="🎞️" size={38} />} title={file ? file.name : 'Elegir archivo'} subtitle={file ? 'Toca para cambiarlo' : 'De tu galería, descargas o nube'} onPress={() => void choose()} />
          <Item icon="search" tile={<Tile3D emoji="📡" size={38} />} title={tvs ? 'Buscar otra vez' : 'Buscar televisores'} subtitle="DLNA y Chromecast en la misma wifi" onPress={() => (busy ? undefined : void search())} />
        </Group>
        {busy ? (
          <Glass style={{ borderRadius: 18, padding: 14, flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <ActivityIndicator />
            <T size={13} style={{ flex: 1 }}>{busy}</T>
          </Glass>
        ) : null}
        {playing ? (
          <Glass raised fire style={{ borderRadius: 22, padding: 16, gap: 10 }}>
            <T weight="semibold">{`En ${playing}`}</T>
            <T size={13} tone="muted">Deja el teléfono en la misma wifi: es él quien envía el archivo.</T>
            <View style={{ flexDirection: 'row' }}>
              <Pill danger label="Detener" icon="stop" onPress={stop} />
            </View>
          </Glass>
        ) : null}
        {tvs ? (
          tvs.length ? (
            <Group>
              {tvs.map((tv, i) => (
                <Item key={`${tv.type}-${tv.host}`} first={i === 0} icon="remote" tile={<Tile3D emoji="📺" size={38} />} title={tv.name} subtitle={tv.type === 'cast' ? 'Chromecast' : 'DLNA'} onPress={() => (busy ? undefined : void play(tv))} />
              ))}
            </Group>
          ) : (
            <T size={13} tone="muted">No apareció ningún televisor. Revisa que esté encendido y en la misma wifi, sin VPN, y busca otra vez.</T>
          )
        ) : null}
        <T size={11} tone="muted">Los videos .mkv no se ven en todos los televisores. Detectar videos dentro de páginas web, como hace Web Video Cast, todavía no está.</T>
      </ScrollView>
    </Screen>
  );
}
