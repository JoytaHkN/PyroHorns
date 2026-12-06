/**
 * P85 — Una imagen generada a pantalla completa, para guardarla en la galería o compartirla (pedido del usuario, 2026-12-06).
 * El resultado se escribe aquí mismo: los avisos flotantes quedan detrás de un `Modal`.
 */
import { useState } from 'react';
import { Image, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { errorSummary } from '@/lib/log';
import { plainPath } from '@/lib/model-files';
import { saveImageToGallery, shareImage } from '@pyrohorns/llama';
import { T } from './text';

export function ImageViewer({ url, alt, onClose }: { url: string; alt: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [status, setStatus] = useState('');
  const withGallery = (then: (content: string) => void) =>
    void saveImageToGallery(plainPath(url)).then(then, (e: unknown) => setStatus(`No se pudo: ${errorSummary(e)}`));

  const button = (label: string, onPress: () => void) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({ borderRadius: 999, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: pressed ? '#555' : '#2A2A2A' })}
    >
      <T size={14} weight="semibold" style={{ color: '#FFF' }}>
        {label}
      </T>
    </Pressable>
  );

  return (
    <Modal visible transparent statusBarTranslucent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.96)', paddingTop: insets.top, paddingBottom: insets.bottom + 12 }}>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Cerrar la imagen" style={{ flex: 1 }}>
          <Image source={{ uri: url }} accessibilityLabel={alt || 'Imagen'} style={{ flex: 1 }} resizeMode="contain" />
        </Pressable>
        {status ? (
          <T size={13} style={{ color: '#FFF', textAlign: 'center', padding: 8 }}>
            {status}
          </T>
        ) : null}
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10, paddingTop: 8 }}>
          {button('Guardar en galería', () => withGallery(() => setStatus('Guardada en la galería, álbum «PyroHorns».')))}
          {button('Compartir', () => withGallery(shareImage))}
          {button('Cerrar', onClose)}
        </View>
      </View>
    </Modal>
  );
}
