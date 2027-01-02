/**
 * Una tira de fichas o pestañas PLEGABLE (P119). Antes se deslizaba de lado y lo que quedaba fuera de la pantalla se perdía
 * (varias capturas del usuario); ahora es una sola fila «Título · lo elegido ▾» que, al tocarla, abre todas las opciones
 * en varias líneas, sin desplazamiento lateral. El nombre se conserva por las pantallas que ya lo usaban.
 */
import { Children, Fragment, isValidElement, useState, type ReactElement, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { usePalette } from '@/theme/use-palette';
import { resumenElegido } from '@/lib/tira-deslizable';
import { useGlass } from './glass';
import { T } from './text';

/** Los hijos sin envolturas (Fragment, listas), para leer lo que tienen marcado. */
function aplanar(hijos: ReactNode): ReactElement[] {
  const fuera: ReactElement[] = [];
  Children.forEach(hijos, (h) => {
    if (!isValidElement(h)) return;
    if (h.type === Fragment) fuera.push(...aplanar((h.props as { children?: ReactNode }).children));
    else fuera.push(h);
  });
  return fuera;
}

export function TiraDeslizable({
  children,
  gap = 6,
  titulo = 'Opciones',
  resumen,
  abierta = false,
}: {
  children: ReactNode;
  gap?: number;
  /** Lo que dice la fila plegada («Categoría», «Sensor»…). */
  titulo?: string;
  /** Lo elegido; si falta, se toma del hijo marcado (`on`, `selected` o `soft={false}`). */
  resumen?: string;
  abierta?: boolean;
}) {
  const look = useGlass();
  const pal = usePalette();
  const [open, setOpen] = useState(abierta);
  const hijos = aplanar(children);
  const elegido = resumen ?? resumenElegido(hijos.map((h) => h.props as Record<string, unknown>));
  return (
    <View style={{ flexGrow: 0, flexShrink: 0, gap: 8 }}>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityLabel={`${titulo}${elegido ? `: ${elegido}` : ''}`}
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => ({
          opacity: pressed ? 0.8 : 1,
          minHeight: 48,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: look.border,
          backgroundColor: look.chip,
          paddingHorizontal: 14,
          paddingVertical: 8,
        })}
      >
        <T size={13} weight="semibold" maxScale={1.3} style={{ flexShrink: 0 }}>{titulo}</T>
        <T size={13} tone="muted" numberOfLines={1} maxScale={1.3} style={{ flex: 1 }}>{elegido ? `· ${elegido}` : ''}</T>
        <T size={14} style={{ color: pal.muted }}>{open ? '▴' : '▾'}</T>
      </Pressable>
      {open ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap, alignItems: 'center' }}>{children}</View> : null}
    </View>
  );
}
