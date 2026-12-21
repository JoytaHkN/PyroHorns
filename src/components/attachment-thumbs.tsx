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
