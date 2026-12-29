/**
 * Selector compacto de modelos en forma de rueda vertical (R6 y R7).
 * Permite desplazarse hacia arriba o abajo para elegir una opción sin alargar la vista.
 */
import { useEffect, useRef } from 'react';
import { Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';
import { usePalette } from '@/theme/use-palette';
import { T } from './text';

export interface WheelOption {
  id: string;
  label: string;
  hint?: string;
}

const ITEM_HEIGHT = 44;

export function ModelWheel({
  options,
  value,
  onChange,
  visibleItems = 3,
}: {
  options: readonly WheelOption[];
  value: string | null;
  onChange: (id: string) => void;
  visibleItems?: number;
}) {
  const pal = usePalette();
  const height = ITEM_HEIGHT * visibleItems;
  const scroll = useRef<ScrollViewInstance>(null);
  // Al cambiar el valor desde fuera (flechas arriba/abajo), la rueda se desplaza a la opción elegida, como las fechas.
  useEffect(() => {
    const index = options.findIndex((o) => o.id === value);
    if (index >= 0) scroll.current?.scrollTo({ y: Math.max(0, index - Math.floor(visibleItems / 2)) * ITEM_HEIGHT, animated: true });
  }, [options, value, visibleItems]);

  return (
    <View
      accessibilityRole="adjustable"
      accessibilityLabel="Rueda de modelos"
      style={{
        height,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: pal.line,
        backgroundColor: pal.surface,
        overflow: 'hidden',
      }}
    >
      <ScrollView
        ref={scroll}
        showsVerticalScrollIndicator={false}
        snapToInterval={ITEM_HEIGHT}
        decelerationRate="fast"
        nestedScrollEnabled
      >
        {options.map((opt) => {
          const selected = opt.id === value;
          return (
            <Pressable
              key={opt.id}
              onPress={() => onChange(opt.id)}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              style={{
                height: ITEM_HEIGHT,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: 14,
                backgroundColor: selected ? 'rgba(255,106,26,0.18)' : 'transparent',
              }}
            >
              <View style={{ flex: 1 }}>
                <T size={14} weight={selected ? 'semibold' : 'medium'} numberOfLines={1}>
                  {opt.label}
                </T>
                {opt.hint ? (
                  <T size={11} tone="muted" numberOfLines={1}>
                    {opt.hint}
                  </T>
                ) : null}
              </View>
              {selected ? <T size={14}>✓</T> : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
