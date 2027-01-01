/** La cola de Transmitir (como la de PlayBridge): archivos, fotos, enlaces y listas IPTV, en el orden en que se verán en la tele. */
import { castMirror } from '@pyrohorns/llama';
import { useState } from 'react';
import { View } from 'react-native';
import { Alert } from '@/components/dialog';
import { TextField } from '@/components/finanzas/ui';
import { Glass } from '@/components/glass';
import { Tile3D } from '@/components/icons';
import { Collapsible, Group, Item, SectionLabel } from '@/components/list';
import { Chip, Pill } from '@/components/premium';
import { T } from '@/components/text';
import { errorSummary } from '@/lib/log';
import { mediaType } from '@/lib/media-type';
import { pickDocuments } from '@/lib/pick';
import { hlsVariants, isHlsMaster, isStreamUrl, mimeOfUrl, nameOfUrl, parseM3u, type PlaylistEntry, type QueueItem, type Variant } from '@/lib/stream';
import { uid } from '@/store/chat';
import { useCast } from '@/store/cast';
import { useCastLibrary } from '@/store/cast-library';
import { Reproductor } from './reproductor';
import { Spinner } from '@/components/spinner';

const fail = (e: unknown) => Alert.alert('No se pudo transmitir', e instanceof Error ? e.message : errorSummary(e));
const kindOf = (mime: string) => (mime.startsWith('image/') ? '🖼️' : mime.startsWith('audio/') ? '🎵' : '🎞️');

export function Cola() {
  const cast = useCast();
  const favorites = useCastLibrary((s) => s.favorites);
  const [link, setLink] = useState('');
  const [working, setWorking] = useState(false);
  const [variants, setVariants] = useState<{ base: string; list: Variant[] } | null>(null);
  const [channels, setChannels] = useState<PlaylistEntry[] | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [ayuda, setAyuda] = useState(false);
  const { tvs, device, queue, at, busy, playing, repeat, shuffle, hold } = cast;

  const pick = async (types: string[], label: string) => {
    // Sin copiarlos: se leen directo de donde están mientras la tele los pide.
    const picked = await pickDocuments({ multiple: true, types, copy: false });
    const items: QueueItem[] = [];
    const skipped: string[] = [];
    for (const p of picked) {
      const mime = mediaType(p.name) ?? (/^(video|audio|image)\//.test(p.mime ?? '') ? p.mime! : null);
      if (mime) items.push({ id: uid(), name: p.name, uri: p.uri, mime });
      else skipped.push(p.name);
    }
    if (items.length) cast.add(items);
    if (skipped.length) Alert.alert('Formato no admitido', `${label}: ${skipped.slice(0, 4).join(', ')}`);
  };

  const addLink = async () => {
    const url = link.trim();
    if (!isStreamUrl(url)) return Alert.alert('Enlace no válido', 'Pega una dirección que empiece con https:// (los http sin cifrar no se envían).');
    setWorking(true);
    try {
      const mime = mimeOfUrl(url);
      const listLike = /\.(m3u8?|m3u)(\?|#|$)/i.test(url);
      if (listLike) {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`El enlace respondió ${res.status}.`);
        const text = await res.text();
        if (isHlsMaster(text)) {
          const list = hlsVariants(text, url);
          if (list.length) return void setVariants({ base: url, list });
        }
        const entries = parseM3u(text);
        // Una lista de canales (varios enlaces) se muestra para elegir; una lista HLS de un solo video se transmite tal cual.
        if (entries.length > 1 || (entries.length === 1 && !/\.(ts|m4s|aac|mp4)(\?|#|$)/i.test(entries[0]!.url) && !text.includes('#EXT-X-TARGETDURATION'))) {
          setChannels(entries);
          setChosen([]);
          return;
        }
      }
      cast.add([{ id: uid(), name: nameOfUrl(url), uri: url, mime: mime ?? 'video/mp4' }]);
      setLink('');
    } catch (e) {
      fail(e);
    } finally {
      setWorking(false);
    }
  };
  const addChosen = () => {
    const picked = (channels ?? []).filter((c) => chosen.includes(c.url));
    cast.add(picked.map((c) => ({ id: uid(), name: c.title, uri: c.url, mime: mimeOfUrl(c.url) ?? 'application/x-mpegURL', group: c.group })));
    setChannels(null);
    setLink('');
  };
  const play = (index: number) => {
    if (!device) return Alert.alert('Falta la tele', 'Busca televisores y elige uno.');
    void cast.playAt(index).catch(fail);
  };

  return (
    <View style={{ gap: 10 }}>
      <Reproductor onError={fail} />
      {busy ? (
        <Glass style={{ borderRadius: 18, padding: 14, flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <Spinner />
          <T size={13} style={{ flex: 1 }}>{busy}</T>
        </Glass>
      ) : null}

      {/* P097: manda «En la tele»: el televisor elegido y sus acciones. */}
      <Glass raised fire style={{ borderRadius: 26, padding: 16, gap: 10 }}>
        <T size={11} weight="bold" tone="muted" style={{ letterSpacing: 1.4 }}>EN LA TELE</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <T size={15} weight="bold" maxScale={1.3}>{device ? `📺 ${device.name}` : 'Ningún televisor elegido'}</T>
            <T size={11} tone="muted" maxScale={1.3}>{device ? `${device.type === 'cast' ? 'Chromecast' : 'DLNA'} · cola ${queue.length ? `de ${queue.length}` : 'vacía'}` : 'DLNA y Chromecast en la misma wifi'}</T>
          </View>
          <Pill small primary label={tvs ? 'Buscar otra vez' : device ? 'Buscar otra' : 'Buscar televisores'} onPress={() => (busy ? undefined : void cast.search().catch(fail))} />
        </View>
        <View style={{ flexDirection: 'row' }}>
          <Pill small label="🖥 Duplicar pantalla" onPress={() => !castMirror() && Alert.alert('No disponible', 'Búscalo en Ajustes → Conexión de dispositivos → Proyección inalámbrica.')} />
        </View>
        <T size={11} tone="muted">Duplicar abre la pantalla inalámbrica de Android: se ve todo el teléfono.</T>
      </Glass>
      {tvs ? (
        tvs.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {tvs.map((tv) => (
              <Chip key={`${tv.type}-${tv.host}`} label={`📺 ${tv.name} · ${tv.type === 'cast' ? 'Chromecast' : 'DLNA'}`} soft={device?.host !== tv.host || device?.type !== tv.type} onPress={() => cast.setDevice(tv)} />
            ))}
          </View>
        ) : (
          <T size={13} tone="muted">No apareció ningún televisor. Revisa que esté encendido y en la misma wifi (no la de invitados) y busca otra vez.</T>
        )
      ) : null}

      <Glass raised style={{ borderRadius: 22, padding: 12, gap: 10 }}>
        <TextField value={link} onChange={setLink} label="Enlace de video o lista (https)" placeholder="https://…/video.mp4, .m3u8 o una lista .m3u" />
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Pill primary label="Agregar" onPress={() => void addLink()} />
          {working ? <Spinner /> : null}
        </View>
      </Glass>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Pill label="🎞️ Videos o audios" onPress={() => void pick(['video/*', 'audio/*', 'application/octet-stream'], 'Videos y audios').catch(fail)} />
        <Pill label="🖼️ Fotos" onPress={() => void pick(['image/*'], 'Fotos').catch(fail)} />
      </View>
      {variants ? (
        <Glass raised style={{ borderRadius: 18, padding: 12, gap: 8 }}>
          <T weight="semibold">Elige la calidad</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {variants.list.map((v) => (
              <Chip key={v.url} label={v.label} soft onPress={() => (cast.add([{ id: uid(), name: `${nameOfUrl(variants.base)} (${v.label})`, uri: v.url, mime: 'application/x-mpegURL' }]), setVariants(null), setLink(''))} />
            ))}
            <Chip label="Dejar que la tele elija" soft onPress={() => (cast.add([{ id: uid(), name: nameOfUrl(variants.base), uri: variants.base, mime: 'application/x-mpegURL' }]), setVariants(null), setLink(''))} />
          </View>
        </Glass>
      ) : null}
      {channels ? (
        <Glass raised style={{ borderRadius: 18, padding: 12, gap: 8 }}>
          <T weight="semibold">{`Lista con ${channels.length} elementos`}</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip label="Todos" soft onPress={() => setChosen(channels.map((c) => c.url))} />
            <Chip label="Ninguno" soft onPress={() => setChosen([])} />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {channels.slice(0, 80).map((c) => (
              <Chip key={c.url} label={`${chosen.includes(c.url) ? '✓ ' : ''}${c.title}`} soft={!chosen.includes(c.url)} onPress={() => setChosen((x) => (x.includes(c.url) ? x.filter((u) => u !== c.url) : [...x, c.url]))} />
            ))}
          </View>
          {channels.length > 80 ? <T size={11} tone="muted">Se muestran los primeros 80.</T> : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pill small primary label={`Agregar ${chosen.length}`} onPress={addChosen} />
            <Pill small label="Cancelar" onPress={() => setChannels(null)} />
          </View>
        </Glass>
      ) : null}
      {favorites.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <T size={12} tone="muted" style={{ width: '100%' }}>Favoritos</T>
          {favorites.slice(0, 8).map((f) => (
            <Chip key={f.uri} label={`★ ${f.name}`} soft onPress={() => cast.add([{ ...f, id: uid() }])} />
          ))}
        </View>
      ) : null}

      <SectionLabel>{`Cola (${queue.length})`}</SectionLabel>
      {queue.length ? (
        <>
          <Group>
            {queue.map((q, i) => (
              <Item
                key={q.id}
                first={i === 0}
                icon="note"
                tile={<Tile3D emoji={playing?.item.id === q.id ? '▶️' : kindOf(q.mime)} size={36} />}
                title={q.name}
                subtitle={`${i === at ? 'Actual · ' : ''}${q.uri.startsWith('https://') ? 'Enlace' : 'Del teléfono'}${q.group ? ` · ${q.group}` : ''}`}
                onPress={() => play(i)}
                onLongPress={() => Alert.alert(q.name, undefined, [
                  { text: 'Subir', onPress: () => cast.move(q.id, -1) },
                  { text: 'Bajar', onPress: () => cast.move(q.id, 1) },
                  { text: favorites.some((f) => f.uri === q.uri) ? 'Quitar de favoritos' : 'Guardar en favoritos', onPress: () => useCastLibrary.getState().toggleFavorite(q) },
                  { text: 'Quitar de la cola', style: 'destructive', onPress: () => cast.remove(q.id) },
                  { text: 'Cancelar', style: 'cancel' },
                ])}
              />
            ))}
          </Group>
          <T size={11} tone="muted">Toca uno para verlo. Mantén pulsado para subirlo, bajarlo, guardarlo en favoritos o quitarlo.</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            <Pill small primary label="▶ Ver la cola" onPress={() => play(at)} />
            {(['no', 'lista', 'una'] as const).map((r) => (
              <Chip key={r} label={r === 'no' ? 'Sin repetir' : r === 'lista' ? '🔁 Repetir la lista' : '🔂 Repetir uno'} soft={repeat !== r} onPress={() => cast.setRepeat(r)} />
            ))}
            <Chip label="🔀 Al azar" soft={!shuffle} onPress={() => cast.setShuffle(!shuffle)} />
            <Chip label="Vaciar" soft onPress={() => cast.clear()} />
          </View>
          {queue.some((q) => q.mime.startsWith('image/')) ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              <T size={12} tone="muted">Cada foto dura</T>
              {[4, 6, 10, 15].map((s) => (
                <Chip key={s} label={`${s} s`} soft={hold !== s} onPress={() => cast.setHold(s)} />
              ))}
            </View>
          ) : null}
        </>
      ) : (
        <T size={13} tone="muted">La cola está vacía. Agrega videos, audios, fotos o enlaces; se ven uno tras otro.</T>
      )}
      <Collapsible title="ℹ Formatos y tele sin DLNA" open={ayuda} onToggle={() => setAyuda(!ayuda)}>
        <View style={{ padding: 12 }}>
          <T size={11} tone="muted">Si la tele no abre un .mkv, se pasa a MP4 sin perder calidad (el audio AC3 o DTS no cabe). Los enlaces los baja la tele sola: no sirven los que piden inicio de sesión o cabeceras especiales. Las teles sin DLNA ni Chromecast solo pueden duplicar la pantalla.</T>
        </View>
      </Collapsible>
    </View>
  );
}
