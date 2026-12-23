import { File } from 'expo-file-system';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { BackHandler, Image, ScrollView, View } from 'react-native';
import { Glass } from '@/components/glass';
import { Group, Item } from '@/components/list';
import { Chip, EmptyState, Pill, SectionRow } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { diag } from '@/lib/diag-log';
import { sendImage } from '@/lib/engine';
import { visionReady } from '@/lib/native';
import { cacheImage, discardImage, readImageDataUrl } from '@/lib/vision-pick';
import { unreadableImageMessage } from '@/lib/vision';
import { copyMessage, fileKind, formatSize, type FileEntry } from '@/lib/files/model';
import { existsIn, listFolder, pickFolder, readText, transfer } from '@/lib/files/fs';
import { errorSummary } from '@/lib/log';
import { useSettings } from '@/store/settings';
import { Alert } from '@/components/dialog';

interface Place {
  uri: string;
  name: string;
}

/**
 * Archivos (P29-F1): el usuario elige carpetas con el selector del sistema; aquí se ven, se leen y se copian o mueven con
 * confirmación. Sin «todo el almacenamiento». Los registros no llevan nombres de archivos ni contenido (S9).
 */
export default function Files() {
  const roots = useSettings((s) => s.fileRoots);
  const addRoot = useSettings((s) => s.addFileRoot);
  const removeRoot = useSettings((s) => s.removeFileRoot);
  const [stack, setStack] = useState<Place[]>([]);
  const [entries, setEntries] = useState<FileEntry[]>([]);
  const [open, setOpen] = useState<FileEntry | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  const fail = (e: unknown, what: string) => {
    diag('archivos', 'fallo', { que: what });
    setMessage(`No se pudo ${what}: ${errorSummary(e).split(':').pop()?.trim() ?? 'error'}`);
  };

  const enter = (place: Place, next: Place[]) => {
    try {
      setEntries(listFolder(place.uri));
      setStack(next);
      setOpen(null);
      setText(null);
      setMessage('');
    } catch (e) {
      fail(e, 'abrir la carpeta');
    }
  };

  const addFolder = async () => {
    try {
      const folder = await pickFolder();
      addRoot(folder);
      enter(folder, [folder]);
    } catch (e) {
      // Cancelar el selector no es un fallo.
      if (!/cancel/i.test(errorSummary(e))) fail(e, 'elegir la carpeta');
    }
  };

  const show = async (entry: FileEntry) => {
    setOpen(entry);
    setText(null);
    setMessage('');
    if (fileKind(entry.name, entry.mime) === 'text') {
      try {
        setText(await readText(entry.uri));
      } catch (e) {
        fail(e, 'leer el archivo');
      }
    }
  };

  // Visión (P77): preguntar por una imagen de la carpeta; la respuesta sale en el chat.
  const askImage = async (ocr: boolean) => {
    if (!open) return;
    try {
      const image = await cacheImage(new File(open.uri));
      router.navigate('/chat');
      void sendImage(image.path, '', visionReady, null, ocr, readImageDataUrl).finally(() => discardImage(image.path));
    } catch (e) {
      setMessage(e instanceof Error && e.message.startsWith('UNREADABLE:') ? unreadableImageMessage(e.message.slice(11)) : `No se pudo usar la imagen: ${errorSummary(e).split(':').pop()?.trim() ?? 'error'}`);
    }
  };

  const move = async (kind: 'copy' | 'move') => {
    if (!open) return;
    try {
      const destination = await pickFolder();
      const exists = existsIn(destination.uri, open.name);
      Alert.alert(kind === 'copy' ? '¿Copiar?' : '¿Mover?', copyMessage(kind, open.name, destination.name, exists), [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: kind === 'copy' ? 'Copiar' : 'Mover',
          onPress: () => {
            void transfer(kind, open.uri, destination.uri)
              .then((name) => {
                diag('archivos', kind === 'copy' ? 'copiado' : 'movido', { ok: true });
                setMessage(`${kind === 'copy' ? 'Copiado' : 'Movido'} como «${name}».`);
                const here = stack[stack.length - 1];
                if (kind === 'move' && here) {
                  setEntries(listFolder(here.uri));
                  setOpen(null);
                }
              })
              .catch((e: unknown) => fail(e, kind === 'copy' ? 'copiar' : 'mover'));
          },
        },
      ]);
    } catch (e) {
      if (!/cancel/i.test(errorSummary(e))) fail(e, 'elegir la carpeta de destino');
    }
  };

  const here = stack[stack.length - 1];
  const up = () => {
    if (open) return setOpen(null);
    const next = stack.slice(0, -1);
    const parent = next[next.length - 1];
    if (parent) enter(parent, next);
    else {
      setStack([]);
      setEntries([]);
    }
  };

  // El gesto «atrás» sube de carpeta antes de salir del apartado.
  const upRef = useRef(up);
  upRef.current = up;
  const inside = stack.length > 0;
  useFocusEffect(
    useCallback(() => {
      if (!inside) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        upRef.current();
        return true;
      });
      return () => sub.remove();
    }, [inside]),
  );

  return (
    <Screen>
      <BackHeader title="Archivos" subtitle="Solo las carpetas que tú eliges" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 56 }}>
        {!here ? (
          <>
            <EmptyState
              icon="folder"
              title="Explorador de PyroHorns"
              text="Elige las carpetas que quieres ver con el selector de Android: PyroHorns solo accede a lo que elijas, sin pedir «todo el almacenamiento». Puedes leer textos, ver imágenes y copiar o mover archivos, siempre con tu confirmación."
            >
              <Pill primary label="Elegir una carpeta" icon="plus" onPress={() => void addFolder()} />
            </EmptyState>
            {roots.length ? (
              <>
                <SectionRow title="Carpetas añadidas" />
                <Group>
                  {roots.map((r, i) => (
                    <Item key={r.uri} first={i === 0} icon="folder" title={r.name} subtitle="Toca para abrir · mantén pulsado para quitarla de la lista" onPress={() => enter(r, [r])} onLongPress={() => removeRoot(r.uri)} />
                  ))}
                </Group>
              </>
            ) : null}
          </>
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <Pill small label="Atrás" icon="back" onPress={up} />
              <View style={{ flex: 1 }}>
                <Chip icon="folder" soft label={stack.map((p) => p.name).join(' / ')} />
              </View>
            </View>
            {open ? (
              <Glass raised style={{ borderRadius: 26 }}>
                <View style={{ padding: 16, gap: 12 }}>
                  <T weight="bold" size={18}>
                    {open.name}
                  </T>
                  <T size={12} tone="muted">
                    {[formatSize(open.size), open.mime].filter(Boolean).join(' · ')}
                  </T>
                  {fileKind(open.name, open.mime) === 'image' ? <Image source={{ uri: open.uri }} style={{ width: '100%', height: 320, borderRadius: 14 }} resizeMode="contain" /> : null}
                  {text !== null ? <T size={12} selectable style={{ fontFamily: 'monospace' }}>{text || '(vacío)'}</T> : null}
                  {fileKind(open.name, open.mime) === 'other' ? <T size={13} tone="muted">No se puede mostrar aquí; sí copiar o mover.</T> : null}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                    {fileKind(open.name, open.mime) === 'image' ? (
                      <>
                        <Pill small primary label="Describir" icon="image" onPress={() => void askImage(false)} />
                        <Pill small label="Transcribir texto" icon="image" onPress={() => void askImage(true)} />
                      </>
                    ) : null}
                    <Pill small primary label="Copiar a…" icon="copy" onPress={() => void move('copy')} />
                    <Pill small label="Mover a…" icon="share" onPress={() => void move('move')} />
                  </View>
                </View>
              </Glass>
            ) : entries.length === 0 ? (
              <EmptyState icon="folder" title="Carpeta vacía" text="No hay nada aquí." />
            ) : (
              <Group>
                {entries.map((entry, i) => (
                  <Item
                    key={entry.uri}
                    first={i === 0}
                    icon={entry.isDir ? 'folder' : 'chat'}
                    title={entry.name}
                    subtitle={entry.isDir ? 'Carpeta' : formatSize(entry.size)}
                    onPress={() => (entry.isDir ? enter(entry, [...stack, entry]) : void show(entry))}
                  />
                ))}
              </Group>
            )}
          </>
        )}
        {message ? (
          <Glass style={{ borderRadius: 18 }}>
            <View style={{ padding: 12 }}>
              <T size={13}>{message}</T>
            </View>
          </Glass>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
