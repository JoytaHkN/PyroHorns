/**
 * Botón flotante del salto de agente (R1–R5): está siempre a la vista sobre el chat, incluso mientras el agente trabaja, pero
 * solo genera el salto cuando el salto está disponible (límite alcanzado o turno terminado y menos de 3 saltos).
 */
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Alert } from '@/components/dialog';
import { tapFeedback } from '@/lib/haptic';
import { canTriggerManualRelief, type ManualReliefAvailability } from '@/lib/manual-relief';
import { manualReliefState, useAgent } from '@/store/agent';
import { usePalette } from '@/theme/use-palette';
import { Glass } from './glass';
import { T } from './text';

/**
 * Estado reactivo del botón en el Taller: se actualiza al cambiar el chat y, solo mientras el agente trabaja, cada segundo (por si
 * vence un límite). Úsalo dentro de un componente pequeño (`WorkshopReliefButton`), no en la pantalla del chat: el reloj volvería
 * a dibujar toda la conversación cada segundo.
 */
export function useWorkshopRelief(path: string): ManualReliefAvailability & { hops: number; jump: () => ManualReliefAvailability } {
  const busy = useAgent((s) => !!s.chats[path]?.busy);
  const items = useAgent((s) => s.chats[path]?.items);
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!busy) return;
    const id = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [busy]);
  const state = manualReliefState(path);
  const can = canTriggerManualRelief(state);
  // `busy` y `items` se leen para suscribir el componente a los cambios del turno.
  void busy;
  void items;
  return {
    ...can,
    hops: state.hops,
    jump: () => useAgent.getState().manualRelief(path),
  };
}

/** Botón del Taller con su propio estado, para que el reloj del salto no vuelva a dibujar el chat entero. */
export function WorkshopReliefButton({ path, inline }: { path: string; inline?: boolean }) {
  const relief = useWorkshopRelief(path);
  return (
    <ReliefButton
      inline={inline}
      available={relief.available}
      reason={relief.reason}
      hops={relief.hops}
      onPress={() => {
        const res = relief.jump();
        if (!res.available) Alert.alert('Salto de agente', res.reason ?? 'El salto aún no está disponible.');
      }}
    />
  );
}

export function ReliefButton({
  available,
  reason,
  hops = 0,
  onPress,
  bottom,
  inline,
}: {
  available: boolean;
  reason?: string;
  hops?: number;
  onPress: () => void;
  /** Distancia desde el borde inferior; por defecto deja sitio al compositor y a la barra de gestos. */
  bottom?: number;
  /** En la fila de botones del chat (`ChatDock`), sin flotar: así no se monta sobre «Ir al final» ni «Ver …». */
  inline?: boolean | undefined;
}) {
  const pal = usePalette();
  const insets = useSafeAreaInsets();
  const [hint, setHint] = useState<string | null>(null);
  return (
    <View pointerEvents="box-none" style={inline ? { alignItems: 'flex-end', gap: 6 } : { position: 'absolute', right: 12, bottom: bottom ?? insets.bottom + 116, alignItems: 'flex-end', gap: 6, zIndex: 5 }}>
      {hint ? (
        <Glass raised style={{ maxWidth: 260, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6 }}>
          <T size={11} tone="muted">{hint}</T>
        </Glass>
      ) : null}
      <Pressable
        onPress={() => {
          tapFeedback();
          if (!available) {
            setHint(reason ?? 'El salto aún no está disponible.');
            return;
          }
          setHint(null);
          onPress();
        }}
        accessibilityRole="button"
        accessibilityLabel={available ? 'Saltar al siguiente agente' : 'Salto de agente: aún no disponible'}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          borderRadius: 999,
          borderWidth: 1,
          borderColor: available ? '#FF6A1A' : pal.line,
          backgroundColor: pressed ? 'rgba(255,106,26,0.28)' : available ? 'rgba(255,106,26,0.18)' : 'rgba(0,0,0,0.45)',
          paddingHorizontal: 13,
          paddingVertical: 9,
          opacity: available ? 1 : 0.75,
        })}
      >
        <T size={14}>⇄</T>
        <T size={13} weight="semibold">{hops > 0 ? `Salto de agente · ${hops}/3` : 'Salto de agente'}</T>
      </Pressable>
    </View>
  );
}
