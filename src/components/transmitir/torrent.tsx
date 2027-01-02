/**
 * P130: pegar el enlace (magnet), el código (huella) o la dirección de un .torrent y ver su video en la tele. Baja con aria2 (la lista de
 * Torrents) y, al terminar, pasa sus videos a la cola de Transmitir. Lo usan la pantalla Transmitir y el mando de TV; este último añade
 * «▶ en la tele» por cada archivo con `accionesArchivo`.
 */
import * as Clipboard from 'expo-clipboard';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { View } from 'react-native';
import { Alert } from '@/components/dialog';
import { TextField } from '@/components/finanzas/ui';
import { Glass } from '@/components/glass';
import { Chip, Pill } from '@/components/premium';
import { T } from '@/components/text';
import { REPRODUCTORES_TV } from '@/lib/control-tv';
import { aLaCola, detenerTorrent, useTorrentRunner } from '@/lib/torrent-runner';
import { fromIncoming, magnetName, type Item, type Source } from '@/lib/torrents';
import { useTorrents } from '@/store/torrents';
import { useTvs } from '@/store/tvs';
import { useVerTorrent } from '@/store/ver-torrent';

const nombreArchivo = (f: string) => f.split('/').pop() ?? f;

export function TorrentTransmitir({ accionesArchivo, alVerCola }: { accionesArchivo?: (rutaLinux: string, nombre: string) => ReactNode; alVerCola?: () => void }) {
  useTorrentRunner();
  const items = useTorrents((s) => s.items);
  const [texto, setTexto] = useState('');
  const ver = useVerTorrent();
  const activa = useTvs((s) => s.tvs.find((t) => t.id === s.activa));
  const viendo = ver.fase !== 'inactivo';
  const pct = ver.total > 0 ? Math.min(100, Math.round((ver.bajado / ver.total) * 100)) : 0;

  const verMientrasBaja = () => {
    if (!activa) return Alert.alert('Ver mientras baja', 'Primero registra tu tele en Explorar → Control remoto de TV y elígela: ahí se abre el video por adb.');
    ver.iniciar(texto, activa).then(() => setTexto('')).catch((e: unknown) => Alert.alert('Ver mientras baja', e instanceof Error ? e.message : String(e)));
  };

  const agregar = (raw: string) => {
    const fuentes = raw.split(/\s+/).map((l) => fromIncoming(l)).filter((s): s is Source => !!s);
    if (!fuentes.length) return Alert.alert('Torrent', 'Pega un enlace magnet, el código del torrent (40 letras y números) o una dirección https que termine en .torrent.');
    useTorrents.getState().add(fuentes, { transmitir: true });
    setTexto('');
    Alert.notice('Agregado', 'Se baja y, al terminar, pasa a la cola de Transmitir.');
  };

  const nuevos = [...items].reverse().slice(0, 8);
  return (
    <View style={{ gap: 10 }}>
      <Glass raised style={{ borderRadius: 22, padding: 12, gap: 10 }}>
        <T weight="semibold">🧲 Torrent a la tele</T>
        <T size={12} tone="muted">Pega el enlace magnet, el código del torrent o la dirección de su archivo .torrent. Se baja al teléfono y luego se transmite. Usa solo material que tengas derecho a bajar.</T>
        <TextField value={texto} onChange={setTexto} placeholder="magnet:?xt=… o el código del torrent" multiline />
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Pill primary label="Bajar y transmitir" disabled={!texto.trim()} onPress={() => agregar(texto)} />
          <Pill label="⚡ Ver mientras baja (experimental)" disabled={!texto.trim() || viendo} onPress={verMientrasBaja} />
          <Pill label="📋 Pegar" onPress={() => void Clipboard.getStringAsync().then((t) => (t.trim() ? setTexto(t.trim()) : undefined))} />
        </View>
      </Glass>
      {viendo || ver.mensaje ? (
        <Glass raised fire={viendo} style={{ borderRadius: 22, padding: 12, gap: 8 }}>
          <T weight="semibold">{viendo ? `⚡ ${ver.nombre} → ${ver.tv}` : '⚡ Ver mientras baja'}</T>
          {viendo ? (
            <T size={12} tone="muted">{`${ver.fase === 'preparando' ? 'Preparando' : ver.fase === 'buscando' ? 'Buscando quién lo comparte' : 'Viéndose en la tele'} · ${pct}% · ${(ver.velocidad / 1e6).toFixed(1)} MB/s · ${ver.conectados} conectados`}</T>
          ) : null}
          {ver.mensaje ? <T size={12} tone="muted">{ver.mensaje}</T> : null}
          {viendo ? (
            <>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                <Pill small label="Cambiar a bajar primero" onPress={() => ver.cambiarABajar()} />
                <Pill small label="Detener" onPress={ver.detener} />
              </View>
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                {REPRODUCTORES_TV.map((r) => <Chip key={r.id} label={r.nombre} soft={ver.reproductor !== r.id} onPress={() => ver.setReproductor(r.id)} />)}
              </View>
              <T size={11} tone="muted">Experimental: si se queda pegado, cambio solo a «bajar primero». Mientras se ve, el video está disponible en tu red Wi-Fi.</T>
            </>
          ) : null}
        </Glass>
      ) : null}
      {nuevos.length === 0 ? <T size={12} tone="muted">Todavía no hay torrents. Lo que pegues aparece aquí con su avance.</T> : null}
      {nuevos.map((i: Item) => (
        <Glass key={i.id} style={{ borderRadius: 16, padding: 10, gap: 6 }}>
          <T weight="semibold" size={14} numberOfLines={2}>{i.name || magnetName(i.uri)}</T>
          <T size={12} tone="muted">
            {i.state === 'espera' ? '○ En espera' : i.state === 'bajando' ? `⬇ ${i.percent}% · ${i.info}` : i.state === 'listo' ? `● Listo${i.files?.length ? ` · ${i.files.length} ${i.files.length === 1 ? 'archivo' : 'archivos'}` : ' · sin videos'}` : `⚠️ ${i.error ?? ''}`}
          </T>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            {i.state === 'bajando' ? <Chip label="Detener" soft onPress={detenerTorrent} /> : null}
            {i.state === 'error' ? <Chip label="Reintentar" soft onPress={() => useTorrents.getState().patch(i.id, { state: 'espera', error: '', transmitir: true })} /> : null}
            {i.state === 'listo' && i.files?.length ? (
              <Chip label="A la cola de Transmitir" onPress={() => { aLaCola(i.files ?? []); alVerCola ? alVerCola() : Alert.notice('Listo', 'Está en la cola de Transmitir.'); }} />
            ) : null}
            <Chip label="Quitar" soft onPress={() => useTorrents.getState().remove(i.id)} />
          </View>
          {i.state === 'listo' && accionesArchivo ? (i.files ?? []).slice(0, 6).map((f) => <View key={f} style={{ gap: 4 }}><T size={12} numberOfLines={1}>{nombreArchivo(f)}</T>{accionesArchivo(f, nombreArchivo(f))}</View>) : null}
        </Glass>
      ))}
    </View>
  );
}
