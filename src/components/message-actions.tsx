/** Los iconos bajo una respuesta, iguales en el chat y en el Taller (solo icono; el nombre lo lee el lector de pantalla). */
import * as Clipboard from 'expo-clipboard';
import { useToast } from 'heroui-native';
import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { exportArtifactPdf } from '@/lib/cuaderno-pdf';
import { respuestaHtml, tituloDeRespuesta } from '@/lib/respuesta-pdf';
import { shortTime } from '@/lib/time-label';
import { speakText, stopSpeaking } from '@/lib/voice/speak';
import { usePalette } from '@/theme/use-palette';
import { Icon, type IconName } from './icons';
import { T } from './text';

/** Copia un texto al portapapeles y avisa. */
export function useCopy() {
  const { toast } = useToast();
  return (text: string, done: string) =>
    void Clipboard.setStringAsync(text).then(
      () => toast.show(done),
      () => toast.show('No se pudo copiar'),
    );
}

export function Action({ icon, label, on, onPress }: { icon: IconName; label: string; on?: boolean; onPress: () => void }) {
  const pal = usePalette();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!on }} hitSlop={6} style={({ pressed }) => ({ padding: 7, borderRadius: 999, backgroundColor: pressed || on ? pal.surface2 : 'transparent' })}>
      <Icon name={icon} size={18} {...(on ? { plasma: true } : { color: pal.muted })} />
    </Pressable>
  );
}

/** La hora corta de un mensaje («14:32», «ayer 14:32»…); sin hora (mensajes viejos) no se dibuja. */
export function TimeStamp({ at }: { at?: number | undefined }) {
  if (!at) return null;
  return <T size={11} tone="muted" style={{ marginHorizontal: 6 }} accessibilityLabel={`Enviado ${shortTime(at)}`}>{shortTime(at)}</T>;
}

/** Compartir, copiar, escuchar y seleccionar; lo propio de cada chat va en `children`. */
export function ReplyActions({ text, at, children }: { text: string; at?: number | undefined; children?: ReactNode }) {
  const pal = usePalette();
  const insets = useSafeAreaInsets();
  const copy = useCopy();
  const { toast } = useToast();
  const [speaking, setSpeaking] = useState(false);
  // P119, etapa 3: la respuesta como PDF, con sus tablas, tarjetas, gráficos y diagramas.
  const guardarPdf = () => {
    const titulo = tituloDeRespuesta(text);
    const fecha = new Date(at ?? Date.now()).toLocaleString('es-CL', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    void exportArtifactPdf(respuestaHtml(text, titulo, fecha), titulo).then(
      (archivo) => toast.show(`PDF guardado: ${archivo}`),
      () => toast.show('No se guardó el PDF'),
    );
  };
  const [picking, setPicking] = useState(false);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Action icon="share" label="Compartir respuesta" onPress={() => void Share.share({ message: text }).catch(() => {})} />
      <Action icon="copy" label="Copiar respuesta" onPress={() => copy(text, 'Respuesta copiada')} />
      <Action
        icon="wave"
        label={speaking ? 'Detener lectura' : 'Escuchar respuesta'}
        on={speaking}
        onPress={() => {
          if (speaking) stopSpeaking();
          else speakText(text);
          setSpeaking(!speaking);
        }}
      />
      <Action icon="select" label="Seleccionar texto de la respuesta" onPress={() => setPicking(true)} />
      <Action icon="down" label="Guardar la respuesta en PDF" onPress={guardarPdf} />
      {children}
      <TimeStamp at={at} />
      <Modal visible={picking} animationType="slide" statusBarTranslucent onRequestClose={() => setPicking(false)}>
        <View style={{ flex: 1, backgroundColor: pal.bg, paddingTop: insets.top + 8, paddingBottom: Math.max(12, insets.bottom) }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingBottom: 8 }}>
            <T weight="semibold" style={{ flex: 1 }}>Mantén pulsado para elegir un trozo</T>
            <Action icon="copy" label="Copiar todo" onPress={() => copy(text, 'Respuesta copiada')} />
            <Action icon="close" label="Cerrar" onPress={() => setPicking(false)} />
          </View>
          <ScrollView contentContainerStyle={{ padding: 14 }}>
            <T selectable size={15} leading={1.53}>{text}</T>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}
