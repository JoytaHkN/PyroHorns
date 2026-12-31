/**
 * P053: las imágenes que el agente nombra en su respuesta, dibujadas debajo de ella (tocar = pantalla completa con zoom, guardar y
 * compartir). Solo las que existen en el teléfono; las rutas se buscan en el proyecto, en `/workspace` de Debian y en la carpeta de
 * proyectos.
 */
import { linuxState } from '@pyrohorns/llama/src/terminal';
import { File } from 'expo-file-system';
import { useMemo } from 'react';
import { View } from 'react-native';
import { imagenesDeRespuesta } from '@/lib/imagenes-respuesta';
import { SHARED_MODELS_DIR } from '@/lib/model-files';
import { RemoteImage } from './markdown';
import { T } from './text';

const existe = (p: string): boolean => new File(`file://${encodeURI(p)}`).exists;

export function ImagenesDeRespuesta({ text, path }: { text: string; path: string }) {
  const imagenes = useMemo(() => {
    let workspace: string | null = null;
    try {
      workspace = linuxState('debian').workspace ?? null;
    } catch {
      workspace = null;
    }
    return imagenesDeRespuesta(text, { proyecto: path, workspace, otras: [SHARED_MODELS_DIR] }, existe);
  }, [text, path]);
  if (!imagenes.length) return null;
  return (
    <View style={{ gap: 8 }}>
      {imagenes.map((img) => (
        <View key={img.ruta} style={{ gap: 2 }}>
          <RemoteImage alt={img.nombre} url={img.uri} />
          <T size={11} tone="muted" numberOfLines={1}>{`🖼 ${img.nombre} · toca para ampliar, guardar o compartir`}</T>
        </View>
      ))}
    </View>
  );
}
