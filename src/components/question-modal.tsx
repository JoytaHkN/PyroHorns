/**
 * Ventanas modales con opciones seleccionables para:
 * - R10: preguntas, ideas o aprobaciones de un modelo o agente (sin mezclarlas en el chat).
 * - R11: configuración del selector automático (modo y proveedores con casillas).
 */
import { Button, Dialog } from 'heroui-native';
import { useEffect, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import {
  SELECTION_MODE_OPTIONS,
  SELECTOR_PROVIDERS,
  type SelectionMode,
} from '@/lib/auto-model-selector';
import { usePalette } from '@/theme/use-palette';
import { T } from './text';
import { NIVELES } from '@/lib/smo/niveles';

const NOTA_NIVELES: Record<SelectionMode, string> = {
  auto: 'Empieza por el nivel 1 y sube solo si el de abajo no sirve para el pedido.',
  hybrid: 'Propone el más capaz de cualquier nivel; el 5 siempre pide tu permiso.',
  manual: 'No se usan: va solo el modelo que elijas.',
};

/** Alto del medio desplazable de una ventana: lo que deja la pantalla tras el título y los botones. */
function useAltoLista(): number {
  const { height } = useWindowDimensions();
  return Math.max(220, height * 0.6);
}

export interface QuestionOption {
  id: string;
  label: string;
  hint?: string;
}

export function AgentQuestionModal({
  open,
  title,
  message,
  options,
  onSelect,
  onClose,
}: {
  open: boolean;
  title: string;
  message: string;
  options: readonly QuestionOption[];
  onSelect: (optionId: string) => void;
  onClose: () => void;
}) {
  const pal = usePalette();
  const alto = useAltoLista();
  return (
    <Dialog isOpen={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay />
        <Dialog.Content>
          <View style={{ gap: 12 }}>
            <Dialog.Title>{title}</Dialog.Title>
            {/* P069: con muchas opciones o un mensaje largo, el medio se desplaza y «Cerrar» sigue a la vista. */}
            <ScrollView style={{ maxHeight: alto }} contentContainerStyle={{ gap: 8 }} nestedScrollEnabled showsVerticalScrollIndicator>
            <Dialog.Description>{message}</Dialog.Description>
              {options.map((opt) => (
                <Pressable
                  key={opt.id}
                  onPress={() => onSelect(opt.id)}
                  accessibilityRole="button"
                  style={({ pressed }) => ({
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: pal.line,
                    backgroundColor: pressed ? 'rgba(255,106,26,0.18)' : pal.surface2,
                  })}
                >
                  <T size={14} weight="medium">{opt.label}</T>
                  {opt.hint ? <T size={11} tone="muted">{opt.hint}</T> : null}
                </Pressable>
              ))}
            </ScrollView>
            <Button variant="secondary" onPress={onClose}>
              <Button.Label>Cerrar</Button.Label>
            </Button>
          </View>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog>
  );
}

export function AutoSelectorConfigModal({
  open,
  initialMode = 'auto',
  initialProviders = ['openrouter', 'opencode', 'ollama'],
  onSave,
  onClose,
}: {
  open: boolean;
  initialMode?: SelectionMode;
  initialProviders?: string[];
  onSave: (mode: SelectionMode, providers: string[]) => void;
  onClose: () => void;
}) {
  const pal = usePalette();
  const [mode, setMode] = useState<SelectionMode>(initialMode);
  const [providers, setProviders] = useState<string[]>(initialProviders);
  // Al abrir de nuevo, se parte de lo guardado (el estado interno no se reinicia al cerrar el diálogo).
  const initialKey = initialProviders.join(',');
  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setProviders(initialKey.split(',').filter(Boolean));
    }
  }, [open, initialMode, initialKey]);

  const alto = useAltoLista();
  const toggleProvider = (id: string) => {
    setProviders((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));
  };

  return (
    <Dialog isOpen={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay />
        <Dialog.Content>
          <View style={{ gap: 12 }}>
            <Dialog.Title>Selector automático de agentes</Dialog.Title>
            <Dialog.Description>Elige cómo seleccionar los modelos y qué proveedores integrar.</Dialog.Description>

            {/* P069: la lista no cabía en la pantalla y no se podía desplazar (ni llegar a «Guardar»). */}
            <ScrollView style={{ maxHeight: alto }} contentContainerStyle={{ gap: 12, paddingBottom: 4 }} nestedScrollEnabled showsVerticalScrollIndicator>
            <View style={{ gap: 6 }}>
              <T size={12} weight="semibold" tone="muted">Modo de selección</T>
              {SELECTION_MODE_OPTIONS.map((opt) => {
                const on = mode === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => setMode(opt.id)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: on ? '#FF6A1A' : pal.line,
                      backgroundColor: on ? 'rgba(255,106,26,0.16)' : pal.surface,
                    }}
                  >
                    <T size={13} weight={on ? 'semibold' : 'medium'}>{opt.label}</T>
                    <T size={11} tone="muted">{opt.hint}</T>
                  </Pressable>
                );
              })}
            </View>

            <View style={{ gap: 4, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: pal.line, backgroundColor: pal.surface }}>
              <T size={12} weight="semibold" tone="muted">Niveles del orquestador</T>
              <T size={11} tone="muted">{NOTA_NIVELES[mode]}</T>
              {NIVELES.map((n) => {
                const apagado = mode === 'manual' || (n.proveedor != null && !providers.includes(n.proveedor));
                return (
                  <View key={n.nivel} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start', opacity: apagado ? 0.45 : 1 }}>
                    <T size={13}>{n.icono}</T>
                    <View style={{ flex: 1 }}>
                      <T size={12} weight="semibold">{`${n.nivel} · ${n.titulo}${apagado && mode !== 'manual' ? ' (apagado)' : ''}`}</T>
                      <T size={11} tone="muted">{n.detalle}</T>
                    </View>
                  </View>
                );
              })}
            </View>

            <View style={{ gap: 6 }}>
              <T size={12} weight="semibold" tone="muted">Proveedores</T>
              {SELECTOR_PROVIDERS.map((p) => {
                const on = providers.includes(p.id);
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => toggleProvider(p.id)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: on ? '#FF6A1A' : pal.line,
                      backgroundColor: on ? 'rgba(255,106,26,0.12)' : pal.surface,
                    }}
                  >
                    <T size={13} weight={on ? 'semibold' : 'medium'}>{p.label}</T>
                    <T size={13}>{on ? '☑' : '☐'}</T>
                  </Pressable>
                );
              })}
            </View>
            </ScrollView>

            <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'flex-end' }}>
              <Button variant="secondary" onPress={onClose}>
                <Button.Label>Cancelar</Button.Label>
              </Button>
              <Button onPress={() => onSave(mode, providers)}>
                <Button.Label>Guardar</Button.Label>
              </Button>
            </View>
          </View>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog>
  );
}
