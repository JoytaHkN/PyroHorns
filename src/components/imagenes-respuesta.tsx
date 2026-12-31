/**
 * P053: las imágenes que el agente nombra en su respuesta, dibujadas debajo de ella (tocar = pantalla completa con zoom, guardar y
 * compartir). Solo las que existen en el teléfono; las rutas se buscan en el proyecto, en `/workspace` de Debian y en la carpeta de
 * proyectos.
 */
import { linuxState } from '@pyrohorns/llama/src/terminal';
import { File } from 'expo-file-system';
import { useMemo } from 'react';
import { View } from 'react-native';
import { imagenesDeInternet, imagenesDeRespuesta } from '@/lib/imagenes-respuesta';
import { SHARED_MODELS_DIR } from '@/lib/model-files';
import { RemoteImage } from './markdown';
import { T } from './text';

const nombreDe = (url: string): string => {
  const ultimo = url.split('?')[0]!.split('/').pop() || 'Imagen';
  try {
    return decodeURIComponent(ultimo);
  } catch {
    return ultimo;
  }
};

const existe = (p: string): boolean => new File(`file://${encodeURI(p)}`).exists;

/** `internet`: también las direcciones de imágenes de internet (chat general), que se cargan al tocarlas (S10-B). */
export function ImagenesDeRespuesta({ text, path, internet }: { text: string; path: string; internet?: boolean }) {
  const imagenes = useMemo(() => {
    let workspace: string | null = null;
    try {
      workspace = linuxState('debian').workspace ?? null;
    } catch {
      workspace = null;
    }
    return imagenesDeRespuesta(text, { proyecto: path, workspace, otras: [SHARED_MODELS_DIR] }, existe);
  }, [text, path]);
  const remotas = useMemo(() => (internet ? imagenesDeInternet(text) : []), [text, internet]);
  if (!imagenes.length && !remotas.length) return null;
  return (
    <View style={{ gap: 8 }}>
      {imagenes.map((img) => (
        <View key={img.ruta} style={{ gap: 2 }}>
          <RemoteImage alt={img.nombre} url={img.uri} />
          <T size={11} tone="muted" numberOfLines={1}>{`🖼 ${img.nombre} · toca para ampliar, guardar o compartir`}</T>
        </View>
      ))}
      {remotas.map((url) => (
        <RemoteImage key={url} alt={nombreDe(url)} url={url} />
      ))}
    </View>
  );
}
