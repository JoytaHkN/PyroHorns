import { shareFile } from '@pyrohorns/llama';
import { linuxState } from '@pyrohorns/llama/src/terminal';
import { Directory, File } from 'expo-file-system';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Group, Item } from '@/components/list';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { Sheet } from '@/components/sheet';
import { T } from '@/components/text';
import { hostPath } from '@/lib/attachments';
import { errorSummary } from '@/lib/log';
import { mediaType } from '@/lib/media-type';
import { fileUri } from '@/lib/model-files';

interface Entry {
  name: string;
  folder: boolean;
  size: number;
}

/** Lo que no aporta mirar y haría la lista interminable. */
const HIDDEN = new Set(['.git', 'node_modules']);
const TEXT_LIMIT = 200_000;
const size = (n: number) => (n < 1024 ? `${n} B` : n < 1_048_576 ? `${Math.round(n / 1024)} KB` : `${(n / 1_048_576).toFixed(1).replace('.', ',')} MB`);
const fail = (e: unknown) => Alert.alert('No se pudo', e instanceof Error ? e.message : errorSummary(e));
const mimeOf = (name: string) => mediaType(name) ?? (/\.pdf$/i.test(name) ? 'application/pdf' : /\.(txt|md|js|ts|tsx|jsx|json|html|css|py|sh|yml|yaml|xml|toml|csv)$/i.test(name) ? 'text/plain' : 'application/octet-stream');

/** Los archivos de un proyecto del Taller: verlos, compartirlos, guardarlos en el teléfono o borrarlos. */
export default function ProyectoArchivos() {
  const { path = '', name = '' } = useLocalSearchParams<{ path: string; name?: string }>();
  const root = hostPath(path, linuxState('debian').workspace);
  const [at, setAt] = useState('');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [open, setOpen] = useState<{ name: string; text: string } | null>(null);
  const here = at ? `${root}/${at}` : root;

  const load = useCallback(() => {
    try {
      const list = new Directory(fileUri(here))
        .list()
        .filter((x) => !HIDDEN.has(x.name))
        .map((x) => ({ name: x.name, folder: x instanceof Directory, size: x instanceof File ? (x.size ?? 0) : 0 }))
        .sort((a, b) => Number(b.folder) - Number(a.folder) || a.name.localeCompare(b.name));
      setEntries(list);
    } catch (e) {
      setEntries([]);
      fail(e);
    }
  }, [here]);
  useEffect(load, [load]);

  const file = (n: string) => new File(fileUri(`${here}/${n}`));
  const see = (e: Entry) => {
    if (e.size > TEXT_LIMIT) return Alert.alert(e.name, 'Es muy grande para verlo aquí: compártelo o guárdalo en el teléfono.');
    file(e.name).text().then((text) => (text.includes('\u0000') ? Alert.alert(e.name, 'No es un archivo de texto: compártelo para abrirlo con otra app.') : setOpen({ name: e.name, text })), fail);
  };
  const save = async (n: string) => {
    let folder: Directory;
    try {
      folder = await Directory.pickDirectoryAsync();
    } catch {
      return;
    }
    try {
      await folder.createFile(n, mimeOf(n)).write(await file(n).bytes());
      Alert.alert('Guardado', n);
    } catch (e) {
      fail(e);
    }
  };
  const remove = (e: Entry) =>
    Alert.alert(`¿Borrar ${e.name}?`, e.folder ? 'Se borra la carpeta con todo lo que tiene. No se puede deshacer.' : 'No se puede deshacer.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: () => {
          try {
            if (e.folder) new Directory(fileUri(`${here}/${e.name}`)).delete();
            else file(e.name).delete();
            load();
          } catch (err) {
            fail(err);
          }
        },
      },
    ]);
  const actions = (e: Entry) =>
    Alert.alert(
      e.name,
      size(e.size),
      [
        { text: 'Ver', onPress: () => see(e) },
        { text: 'Compartir', onPress: () => void shareFile(`${here}/${e.name}`, mimeOf(e.name)).catch(fail) },
        { text: 'Guardar en el teléfono', onPress: () => void save(e.name) },
        { text: 'Borrar', style: 'destructive', onPress: () => remove(e) },
        { text: 'Cancelar', style: 'cancel' },
      ],
    );

  return (
    <Screen>
      <BackHeader title={open ? open.name : 'Archivos'} subtitle={open ? at || name : `${name}${at ? ` / ${at}` : ''}`} />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
        {entries.length || at ? (
          <Group>
            {at ? <Item first icon="back" title="Subir un nivel" onPress={() => setAt(at.split('/').slice(0, -1).join('/'))} /> : null}
            {entries.map((e, i) => (
              <Item
                key={e.name}
                first={!at && i === 0}
                icon={e.folder ? 'folder' : 'note'}
                title={e.name}
                subtitle={e.folder ? undefined : size(e.size)}
                onPress={() => (e.folder ? setAt(at ? `${at}/${e.name}` : e.name) : actions(e))}
                onLongPress={e.folder ? () => remove(e) : undefined}
              />
            ))}
          </Group>
        ) : (
          <T tone="muted">Esta carpeta está vacía.</T>
        )}
        <T size={11} tone="muted">Toca un archivo para ver las opciones; mantén pulsada una carpeta para borrarla.</T>
      </ScrollView>
      <Sheet open={!!open} onClose={() => setOpen(null)} full>
        <ScrollView style={{ flex: 1 }}>
          <T size={12} weight="mono" selectable>{open?.text ?? ''}</T>
        </ScrollView>
        <View style={{ flexDirection: 'row', paddingTop: 8 }}>
          <Pill small label="Cerrar" onPress={() => setOpen(null)} />
        </View>
      </Sheet>
    </Screen>
  );
}
