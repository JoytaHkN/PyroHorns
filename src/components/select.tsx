/**
 * Selector desplegable del formulario de perfil: un campo que abre la lista, con buscador cuando es larga, una o varias
 * opciones y, si no está lo que se busca, añadirlo a mano.
 */
import { Button, Input } from 'heroui-native';
import { useState } from 'react';
import { FlatList, Modal, Pressable, View } from 'react-native';
import { usePalette } from '@/theme/use-palette';
import { Glass, useGlass } from './glass';
import { T } from './text';

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

interface SelectProps {
  label: string;
  /** Lo que se ve en el campo; vacío muestra el texto de ayuda. */
  value: string;
  placeholder: string;
  options: readonly string[];
  selected: (option: string) => boolean;
  onPick: (option: string) => void;
  /** Varias opciones: la lista sigue abierta hasta «Listo». */
  multiple?: boolean;
  /** Permite escribir algo que no está en la lista. */
  custom?: boolean;
  /** Opciones escritas a mano que ya estaban guardadas. */
  extra?: readonly string[];
  onClear?: () => void;
  flex?: number;
}

export function Select({ label, value, placeholder, options, selected, onPick, multiple, custom, extra = [], onClear, flex }: SelectProps) {
  const pal = usePalette();
  const glass = useGlass();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const all = [...options, ...extra.filter((e) => !options.some((o) => fold(o) === fold(e)))];
  const q = fold(query.trim());
  const shown = q ? all.filter((o) => fold(o).includes(q)) : all;
  const canAdd = custom && q && !all.some((o) => fold(o) === q);
  const close = () => {
    setOpen(false);
    setQuery('');
  };
  const pick = (option: string) => {
    onPick(option);
    if (multiple) setQuery('');
    else close();
  };

  return (
    <View style={{ flex }}>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value || placeholder}`}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: pal.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 12, backgroundColor: pressed ? pal.surface2 : glass.chip })}
      >
        <T size={14} tone={value ? 'text' : 'muted'} style={{ flex: 1 }}>
          {value || placeholder}
        </T>
        <T size={14} tone="muted">
          ▾
        </T>
      </Pressable>
      <Modal visible={open} transparent statusBarTranslucent animationType="fade" onRequestClose={close}>
        <Pressable onPress={close} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 20 }}>
          {/* El toque dentro de la lista no la cierra. */}
          <Glass style={{ borderRadius: 20, maxHeight: '80%' }}>
          <Pressable onPress={() => undefined} style={{ padding: 14, gap: 8, flexShrink: 1 }}>
            <T weight="semibold">{label}</T>
            {all.length > 8 || custom ? (
              <Input value={query} onChangeText={setQuery} placeholder={custom ? 'Buscar o escribir otro' : 'Buscar'} accessibilityLabel={`Buscar en ${label}`} />
            ) : null}
            <FlatList
              data={shown}
              keyExtractor={(o) => o}
              keyboardShouldPersistTaps="handled"
              style={{ flexGrow: 0, flexShrink: 1 }}
              ListHeaderComponent={
                canAdd ? (
                  <Pressable hitSlop={8} onPress={() => pick(query.trim())} style={{ paddingVertical: 12 }}>
                    <T size={14} weight="semibold">{`Añadir «${query.trim()}»`}</T>
                  </Pressable>
                ) : undefined
              }
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => pick(item)}
                  accessibilityRole={multiple ? 'checkbox' : 'radio'}
                  accessibilityState={{ checked: selected(item) }}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 4, borderTopWidth: 1, borderTopColor: pal.line, opacity: pressed ? 0.6 : 1 })}
                >
                  <T size={14} weight={selected(item) ? 'semibold' : 'regular'} style={{ flex: 1 }}>
                    {item}
                  </T>
                  {selected(item) ? <T size={14}>✓</T> : null}
                </Pressable>
              )}
            />
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
              {onClear && value ? (
                <Button variant="ghost" onPress={() => { onClear(); close(); }}>
                  <Button.Label>Borrar</Button.Label>
                </Button>
              ) : null}
              <Button variant="ghost" onPress={close}>
                <Button.Label>{multiple ? 'Listo' : 'Cerrar'}</Button.Label>
              </Button>
            </View>
          </Pressable>
          </Glass>
        </Pressable>
      </Modal>
    </View>
  );
}
