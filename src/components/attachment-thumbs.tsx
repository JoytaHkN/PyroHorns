/**
 * Miniaturas de lo que se adjunta a un mensaje del usuario (Taller y chat general se ven igual): las imágenes salen en pequeño
 * y, al tocarlas, se abren en grande con zoom; los demás archivos, como una etiqueta con su nombre.
 */
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { usePalette } from '@/theme/use-palette';
import { ImageViewer } from './image-viewer';
import { T } from './text';

export const THUMB_SIZE = 112;

export function ImageThumb({ url, name }: { url: string; name: string }) {
  const pal = usePalette();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="imagebutton" accessibilityLabel={`Ver la imagen ${name} en grande`}>
        <Image source={{ uri: url }} style={{ width: THUMB_SIZE, height: THUMB_SIZE, borderRadius: 12, backgroundColor: pal.line }} resizeMode="cover" />
      </Pressable>
      {open ? <ImageViewer url={url} alt={name} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

/**
 * Miniatura de un adjunto que todavía no se envió. Tocar la imagen la abre en grande (zoom, arrastre y doble toque);
 * **solo la ✕ de la esquina superior derecha la quita**. Los archivos que no son imagen solo se quitan con la ✕.
 */
export function PendingThumb({ url, name, size, image, onRemove }: { url: string; name: string; size: number; image: boolean; onRemove: () => void }) {
  const pal = usePalette();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ width: size, height: size }}>
      <Pressable
        onPress={image ? () => setOpen(true) : undefined}
        disabled={!image}
        accessibilityRole={image ? 'imagebutton' : 'text'}
        accessibilityLabel={image ? `Ver ${name} en grande` : name}
        style={{ width: size, height: size, borderRadius: 12, borderWidth: 1, borderColor: pal.line, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}
      >
        {image ? <Image source={{ uri: url }} style={{ width: size, height: size }} resizeMode="cover" /> : <T size={22}>📄</T>}
      </Pressable>
      <Pressable
        onPress={onRemove}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={`Quitar ${name}`}
        style={{ position: 'absolute', top: 2, right: 2, width: 20, height: 20, borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center' }}
      >
        <T size={11} style={{ color: '#FFF' }}>✕</T>
      </Pressable>
      {open ? <ImageViewer url={url} alt={name} onClose={() => setOpen(false)} /> : null}
    </View>
  );
}

export function FileChip({ name }: { name: string }) {
  const pal = usePalette();
  return (
    <View style={{ borderRadius: 12, borderWidth: 1, borderColor: pal.line, paddingHorizontal: 10, paddingVertical: 8, maxWidth: 220 }}>
      <T size={12} numberOfLines={2}>{`📎 ${name.replace(/^\d+-/, '')}`}</T>
    </View>
  );
}

export function ThumbRow({ children, topGap }: { children: React.ReactNode; topGap: boolean }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: topGap ? 8 : 0 }}>{children}</View>;
}
