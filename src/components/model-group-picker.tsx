/**
 * Selector de modelos del Taller (P072, decisión B): con 8 modelos o menos se mantiene la rueda de siempre; con más (p. ej. los 42
 * de OpenCode), un desplegable por grupos como el del chat general — ⭐ «OpenCode Go» (tu plan) primero, cada proveedor plegable con
 * un ✓ en el elegido y un buscador que enseña todo en una lista. Toda la lógica (umbral, agrupar, abrir grupo, filtrar) vive en
 * `lib/model-wheel.ts`, probada aparte.
 */
import { useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { usePalette } from '@/theme/use-palette';
import { Collapsible } from './list';
import { ModelWheelPicker } from './model-wheel';
import { T } from './text';
import { defaultOpenGroup, filterOptions, groupModels, WHEEL_MAX, type GroupOption } from '@/lib/model-wheel';

function Row({ opt, selected, onPress }: { opt: GroupOption; selected: boolean; onPress: () => void }) {
  const pal = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, backgroundColor: selected ? pal.surface2 : 'transparent' }}
    >
      <View style={{ flex: 1 }}>
        <T size={14} weight={selected ? 'semibold' : 'regular'} numberOfLines={1}>{opt.label}</T>
        {opt.description ? <T size={11} tone="muted" numberOfLines={2}>{opt.description}</T> : null}
        {opt.hint ? <T size={9} tone="muted" numberOfLines={1}>{opt.hint}</T> : null}
      </View>
      {selected ? <T size={14}>✓</T> : null}
    </Pressable>
  );
}

export function ModelGroupPicker({
  title = 'Modelo',
  options,
  value,
  onChange,
}: {
  /** Vacío: la pantalla ya pone su título. */
  title?: string;
  options: readonly GroupOption[];
  value: string | null;
  onChange: (id: string) => void;
}) {
  const pal = usePalette();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string[] | null>(null);
  const groups = useMemo(() => groupModels(options), [options]);

  // P072 (decisión B): la rueda de siempre con pocos modelos; el desplegable por grupos con muchos.
  if (options.length <= WHEEL_MAX) return <ModelWheelPicker title={title} options={options} value={value} onChange={onChange} />;

  const q = query.trim();
  const defKey = defaultOpenGroup(groups, value);
  const openKeys = open ?? (defKey ? [defKey] : []);
  const toggle = (key: string) =>
    setOpen((prev) => {
      const base = prev ?? (defKey ? [defKey] : []);
      return base.includes(key) ? base.filter((k) => k !== key) : [...base, key];
    });
  const filtered = filterOptions(options, q);
  const elegido = options.find((o) => o.id === value);

  return (
    <View style={{ gap: 6 }}>
      <T size={12} weight="semibold" tone="muted">{[title, `${options.length} modelos`].filter(Boolean).join(' · ')}</T>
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
      {q ? (
        filtered.length ? (
          <View style={{ borderRadius: 14, borderWidth: 1, borderColor: pal.line, overflow: 'hidden' }}>
            {filtered.map((o) => (
              <Row key={o.id} opt={o} selected={o.id === value} onPress={() => onChange(o.id)} />
            ))}
          </View>
        ) : (
          <T size={12} tone="muted">{`Nada con «${q}».`}</T>
        )
      ) : (
        <>
          {groups.map((g) => (
            <Collapsible
              key={g.key}
              title={g.star ? `⭐ ${g.name} · tu plan` : g.name}
              detail={`${g.options.length} modelos${g.star ? ' de pago' : ''}${g.options.some((o) => o.id === value) ? ' · elegido aquí' : ''}`}
              open={openKeys.includes(g.key)}
              onToggle={() => toggle(g.key)}
            >
              {g.options.map((o) => (
                <Row key={o.id} opt={o} selected={o.id === value} onPress={() => onChange(o.id)} />
              ))}
            </Collapsible>
          ))}
          <T size={11} tone="muted">{elegido ? `Elegido: ${elegido.label}` : 'Abre un grupo y toca un modelo para elegirlo.'}</T>
        </>
      )}
    </View>
  );
}
