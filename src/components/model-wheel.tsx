/**
 * Selector compacto de modelos en forma de rueda vertical (R6 y R7), como el de las fechas: el modelo elegido queda en la franja
 * del centro; al girar la rueda con el dedo se elige el que se detiene en el centro, y las flechas ▲/▼ pasan al anterior o al
 * siguiente. Con muchos modelos, un buscador acorta la rueda. Se usa en el Taller (opciones del agente) y en el chat general.
 */
import { useEffect, useRef, useState } from 'react';
import { PixelRatio, Pressable, ScrollView, TextInput, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';
import { wheelItemHeight, wheelIndexAt, wheelStep, type WheelOption } from '@/lib/model-wheel';
import { T } from './text';

export type { WheelOption };

export function ModelWheel({
  options,
  value,
  onChange,
  visibleItems = 5,
  label = 'Rueda de modelos',
}: {
  options: readonly WheelOption[];
  value: string | null;
  onChange: (id: string) => void;
  visibleItems?: number;
  /** Lo que anuncia el lector de pantalla: la misma rueda sirve para sistemas, voces, etc. */
  label?: string;
}) {
  const pal = usePalette();
  const ui = useSettings((s) => s.uiFontScale);
  const item = wheelItemHeight(ui, PixelRatio.getFontScale());
  const pad = item * Math.floor(visibleItems / 2);
  const scroll = useRef<ScrollViewInstance>(null);
  const dragging = useRef(false);
  const first = useRef(true);
  const lastY = useRef(0);
  const fallback = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selected = options.findIndex((o) => o.id === value);
  // Al cambiar el valor desde fuera (flechas, buscador o un toque), la rueda lleva esa opción a la franja del centro. Depende
  // del índice, no de la lista (que es nueva en cada redibujo mientras el agente escribe), y no se mueve mientras el dedo gira.
  useEffect(() => {
    if (dragging.current) return;
    if (selected >= 0) scroll.current?.scrollTo({ y: selected * item, animated: !first.current });
    first.current = false;
  }, [selected, item]);
  useEffect(() => () => {
    if (fallback.current) clearTimeout(fallback.current);
  }, []);

  // Solo lo que mueve el dedo elige: el desplazamiento que hace la propia rueda no cambia el modelo.
  const pick = (y: number) => {
    if (fallback.current) clearTimeout(fallback.current);
    fallback.current = null;
    if (!dragging.current) return;
    dragging.current = false;
    const picked = options[wheelIndexAt(y, item, options.length)];
    if (picked && picked.id !== value) onChange(picked.id);
  };
  const settle = (e: NativeSyntheticEvent<NativeScrollEvent>) => pick(e.nativeEvent.contentOffset.y);

  return (
    <View
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: options.find((o) => o.id === value)?.label ?? 'Sin elegir' }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        const next = wheelStep(options, value, e.nativeEvent.actionName === 'increment' ? 1 : -1);
        if (next) onChange(next.id);
      }}
      style={{ height: item * visibleItems, borderRadius: 14, borderWidth: 1, borderColor: pal.line, backgroundColor: pal.surface, overflow: 'hidden' }}
    >
      {/* Franja del centro: lo que queda dentro es lo elegido. */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: pad, height: item, backgroundColor: 'rgba(255,106,26,0.18)', borderTopWidth: 1, borderBottomWidth: 1, borderColor: pal.line }} />
      <ScrollView
        ref={scroll}
        showsVerticalScrollIndicator={false}
        snapToInterval={item}
        decelerationRate="fast"
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingVertical: pad }}
        // Al abrir ya está en su sitio (antes de medirse, `scrollTo` puede no llegar).
        contentOffset={{ x: 0, y: Math.max(0, options.findIndex((o) => o.id === value)) * item }}
        onScrollBeginDrag={() => (dragging.current = true)}
        onScroll={(e) => (lastY.current = e.nativeEvent.contentOffset.y)}
        scrollEventThrottle={64}
        onMomentumScrollBegin={() => {
          // Con impulso, elige «momentum end»; el plan B de abajo no hace falta.
          if (fallback.current) clearTimeout(fallback.current);
          fallback.current = null;
        }}
        onMomentumScrollEnd={settle}
        onScrollEndDrag={(e) => {
          // Sin impulso no llega «momentum end»: se elige al soltar, cuando ya está en su sitio; si no, al quedarse quieta.
          const y = e.nativeEvent.contentOffset.y;
          lastY.current = y;
          if (Math.abs(y - Math.round(y / item) * item) < 1) return settle(e);
          if (fallback.current) clearTimeout(fallback.current);
          fallback.current = setTimeout(() => pick(lastY.current), 700);
        }}
      >
        {options.map((opt) => {
          const selected = opt.id === value;
          return (
            <Pressable
              key={opt.id}
              onPress={() => onChange(opt.id)}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              style={{ height: item, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, opacity: selected ? 1 : 0.7 }}
            >
              <View style={{ flex: 1 }}>
                <T size={14} weight={selected ? 'semibold' : 'medium'} numberOfLines={1}>
                  {opt.label}
                </T>
                {opt.description || opt.hint ? (
                  <T size={11} tone="muted" numberOfLines={1}>
                    {opt.description ?? opt.hint}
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

/** La rueda con su título, las flechas ▲/▼ y, si hay muchos modelos, un buscador que la acorta. */
export function ModelWheelPicker({
  title = 'Modelo',
  options,
  value,
  onChange,
  visibleItems = 5,
  searchable = true,
}: {
  /** Vacío: solo «3 de 20» (cuando la pantalla ya pone su título). */
  title?: string;
  /** Falso donde la pantalla ya tiene su propio buscador (el selector del chat general). */
  searchable?: boolean;
  options: readonly WheelOption[];
  value: string | null;
  onChange: (id: string) => void;
  visibleItems?: number;
}) {
  const pal = usePalette();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = q ? options.filter((o) => `${o.label} ${o.description ?? ''} ${o.hint ?? ''} ${o.id}`.toLowerCase().includes(q)) : options;
  const step = (delta: number) => {
    const next = wheelStep(shown, value, delta);
    if (next) onChange(next.id);
  };
  const at = shown.findIndex((o) => o.id === value);
  // P028.11: si el filtro deja fuera el modelo elegido, la franja del centro enseña otro sin elegirlo. Se dice, para que no parezca
  // un cambio de selección.
  const elegido = options.find((o) => o.id === value);
  const ocultoPorFiltro = !!q && !!elegido && at < 0;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <T size={12} weight="semibold" tone="muted" style={{ flex: 1 }}>
          {[title, at >= 0 ? `${at + 1} de ${shown.length}` : `${shown.length} para elegir`].filter(Boolean).join(' · ')}
        </T>
        <Pressable onPress={() => step(-1)} accessibilityRole="button" accessibilityLabel="Modelo anterior" hitSlop={8} style={{ paddingHorizontal: 10, paddingVertical: 4 }}>
          <T size={15}>▲</T>
        </Pressable>
        <Pressable onPress={() => step(1)} accessibilityRole="button" accessibilityLabel="Modelo siguiente" hitSlop={8} style={{ paddingHorizontal: 10, paddingVertical: 4 }}>
          <T size={15}>▼</T>
        </Pressable>
      </View>
      {searchable && options.length > 8 ? (
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Buscar modelo"
          placeholderTextColor={pal.muted}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Buscar modelo"
          style={{ borderRadius: 12, borderWidth: 1, borderColor: pal.line, color: pal.text, paddingHorizontal: 12, paddingVertical: 7 }}
        />
      ) : null}
      {ocultoPorFiltro ? (
        <T size={11} tone="muted" accessibilityLiveRegion="polite">{`Tu modelo elegido (${elegido?.label}) no aparece con este filtro: la rueda no lo cambia. Toca uno de la lista para elegirlo.`}</T>
      ) : null}
      {shown.length ? (
        <ModelWheel label={title ? `Rueda de ${title.toLowerCase()}` : undefined} options={shown} value={value} onChange={onChange} visibleItems={shown.length <= 3 ? 3 : visibleItems} />
      ) : (
        <T size={12} tone="muted">{`Nada con «${query.trim()}».`}</T>
      )}
    </View>
  );
}
