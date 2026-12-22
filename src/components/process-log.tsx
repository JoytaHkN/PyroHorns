import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { STEP_ICON, liveSteps, stepsTitle, type ProcessStep } from '@/lib/process-steps';
import { usePalette } from '@/theme/use-palette';
import { T } from './text';

/** Bitácora de proceso: en vivo, los últimos 3 pasos; al terminar, plegada en «🧠 Proceso · N pasos». */
export function ProcessLog({ steps, live }: { steps?: ProcessStep[]; live: boolean }) {
  const pal = usePalette();
  const [open, setOpen] = useState(false);
  if (!steps?.length) return null;
  const shown = live ? liveSteps(steps) : open ? steps : [];
  return (
    <View style={{ gap: 4 }}>
      {live ? null : (
        <Pressable
          onPress={() => setOpen((v) => !v)}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={`${stepsTitle(steps)}. Toca para ${open ? 'ocultar' : 'ver'}`}
          style={{ alignSelf: 'flex-start' }}
        >
          <T size={13} tone="muted">
            🧠 {stepsTitle(steps)} · {open ? 'ocultar' : 'ver'}
          </T>
        </Pressable>
      )}
      {shown.length ? (
        <View style={{ borderLeftWidth: 2, borderLeftColor: pal.line, paddingLeft: 10, gap: 3 }}>
          {shown.map((s, i) => (
            <T key={`${s.at}-${i}`} size={12} tone="muted" selectable style={{ lineHeight: 17 }}>
              {STEP_ICON[s.kind]} {s.text}
            </T>
          ))}
        </View>
      ) : null}
    </View>
  );
}
