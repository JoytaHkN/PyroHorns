/** Los controles de lo que suena en la tele: anterior, pausa, siguiente, barra de avance, volumen y detener. */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Glass } from '@/components/glass';
import { Pill } from '@/components/premium';
import { T } from '@/components/text';
import { clock } from '@/lib/cast-plan';
import { fraction } from '@/lib/stream';
import { useCast } from '@/store/cast';
import { usePalette } from '@/theme/use-palette';

export function Reproductor({ onError }: { onError: (e: unknown) => void }) {
  const pal = usePalette();
  const [width, setWidth] = useState(280);
  const { playing, status, queue, at, next, previous, stop, control } = useCast();
  if (!playing) return null;
  const act = (action: 'pause' | 'play' | 'seek' | 'volume', value?: number) => void control(action, value).catch(onError);
  const position = status?.position ?? 0;
  const duration = status?.duration ?? 0;
  const volume = status?.volume ?? -1;
  const paused = status?.state === 'paused';
  return (
    <Glass raised fire style={{ borderRadius: 22, padding: 16, gap: 10 }}>
      <T weight="semibold">{`En ${playing.tv.name}`}</T>
      <T size={13} numberOfLines={1}>{playing.title}</T>
      {playing.silent ? (
        <T size={13} tone="muted">La tele aceptó la orden pero aún no pide el archivo: acepta el aviso en la tele si sale uno y, si tienes la VPN encendida, apágala.</T>
      ) : duration ? (
        <>
          <Pressable
            onPress={(e) => act('seek', Math.round((e.nativeEvent.locationX / Math.max(1, width)) * duration))}
            accessibilityRole="adjustable"
            accessibilityLabel="Barra de avance"
            style={{ height: 22, justifyContent: 'center' }}
            onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          >
            <View style={{ height: 6, borderRadius: 3, backgroundColor: pal.surface2, overflow: 'hidden' }}>
              <View style={{ width: `${Math.round(fraction({ position, duration }) * 100)}%`, height: 6, backgroundColor: pal.ink }} />
            </View>
          </Pressable>
          <T size={12} tone="muted">{`${clock(position)} / ${clock(duration)}${paused ? ' · en pausa' : status?.state === 'buffering' ? ' · cargando' : ''}`}</T>
        </>
      ) : (
        <T size={13} tone="muted">{playing.item.uri.startsWith('https://') ? 'La tele baja el enlace por su cuenta.' : 'Deja el teléfono en la misma wifi: es él quien envía el archivo.'}</T>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {queue.length > 1 ? <Pill small label="⏮" onPress={() => void previous().catch(onError)} /> : null}
        {playing.image ? null : <Pill small label="−10 s" onPress={() => act('seek', Math.max(0, position - 10))} />}
        {playing.image ? null : <Pill small primary label={paused ? '▶ Seguir' : '⏸ Pausa'} onPress={() => act(paused ? 'play' : 'pause')} />}
        {playing.image ? null : <Pill small label="+30 s" onPress={() => act('seek', position + 30)} />}
        {queue.length > 1 ? <Pill small label="⏭" onPress={() => void next().catch(onError)} /> : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        {volume >= 0 && !playing.image ? (
          <>
            <Pill small label="Vol −" onPress={() => act('volume', Math.max(0, volume - 5))} />
            <Pill small label={`Vol + (${volume})`} onPress={() => act('volume', Math.min(100, volume + 5))} />
          </>
        ) : null}
        <Pill small danger label="Detener" icon="stop" onPress={() => void stop().catch(onError)} />
        <T size={11} tone="muted">{queue.length > 1 ? `${at + 1} de ${queue.length}` : ''}</T>
      </View>
    </Glass>
  );
}
