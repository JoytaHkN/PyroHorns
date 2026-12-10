import { linuxState } from '@pyrohorns/llama/src/terminal';
import * as Clipboard from 'expo-clipboard';
import { Directory, File } from 'expo-file-system';
import { Switch } from 'heroui-native';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, View } from 'react-native';
import { Glass } from '@/components/glass';
import { Group, Item, SectionLabel } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { addFiles, embedModelPath, type Picked } from '@/lib/doc-index';
import { runJob } from '@/lib/linux-job';
import { diag } from '@/lib/diag-log';
import { errorSummary } from '@/lib/log';
import {
  CLOUDS, LIST_FILE, connectedClouds, copyScript, downloadDir, joinPath, listScript, loginLink, loginScript, logoutScript, parentPath,
  parseList, safeNotice, statusScript, type CloudEntry, type CloudId,
} from '@/lib/nubes';
import { useLibrary } from '@/store/library';
import { Alert } from '@/components/dialog';

/** Todo lo descargado dentro de una carpeta (sin las ocultas), listo para leerlo en una biblioteca. */
function localFiles(root: Directory): Picked[] {
  const out: Picked[] = [];
  const pending = [root];
  while (pending.length) {
    for (const e of pending.shift()!.list()) {
      if (e.name.startsWith('.')) continue;
      if (e instanceof Directory) pending.push(e);
      else out.push({ name: e.name, uri: e.uri, source: e.uri, stamp: `${e.size ?? 0}:${e.modificationTime ?? 0}` });
    }
  }
  return out;
}

export default function Nubes() {
  const state = linuxState('debian');
  const [connected, setConnected] = useState<CloudId[] | null>(null);
  const [readOnly, setReadOnly] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [open, setOpen] = useState<{ cloud: CloudId; path: string; entries: CloudEntry[] } | null>(null);
  const cancel = useRef<(() => void) | null>(null);

  /** Una orden en Debian, con su aviso en pantalla; devuelve la salida o lanza con las últimas líneas. */
  const job = async (title: string, script: string, onLine?: (line: string) => void) => {
    setBusy(title);
    try {
      const { code, output } = await runJob(script, false, title, onLine, (c) => (cancel.current = c));
      if (code === 130) return null;
      if (code !== 0) throw new Error(output.split('\n').slice(-6).join('\n') || `Código ${code}`);
      return output;
    } finally {
      setBusy(null);
      cancel.current = null;
    }
  };
  const fail = (e: unknown) => Alert.alert('No se pudo', e instanceof Error ? e.message : errorSummary(e));

  const refresh = async () => {
    const output = await job('Mirando tus cuentas…', statusScript());
    if (output !== null) setConnected(connectedClouds(output));
  };
  useEffect(() => {
    if (state.installed) void refresh().catch(fail);
    // Salir de la pantalla corta lo que estuviera esperando.
    return () => cancel.current?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.installed]);

  const login = async (cloud: CloudId) => {
    let opened = false;
    setLink(null);
    diag('nubes', 'inicio', { nube: cloud });
    try {
      const done = await job('Preparando rclone (la primera vez se instala y puede tardar varios minutos)…', loginScript(cloud, readOnly), (line) => {
        const notice = safeNotice(line);
        if (notice) diag('nubes', 'rclone', { aviso: notice });
        const url = loginLink(line);
        if (!url || opened) return;
        opened = true;
        setLink(url);
        setBusy('Autoriza en el navegador que se abrió y vuelve aquí…');
        diag('nubes', 'enlace', { nube: cloud });
        void Linking.openURL(url);
      });
      diag('nubes', 'fin', { nube: cloud, resultado: done === null ? 'cancelado' : 'ok' });
      if (done !== null) await refresh();
    } catch (e) {
      diag('nubes', 'fallo', { nube: cloud, error: errorSummary(e) });
      fail(e);
    } finally {
      setLink(null);
    }
  };

  const browse = async (cloud: CloudId, path: string) => {
    try {
      if ((await job('Leyendo la carpeta…', listScript(cloud, path))) === null) return;
      const entries = parseList(await new File(`file://${state.workspace}/${LIST_FILE}`).text());
      setOpen({ cloud, path, entries });
    } catch (e) {
      fail(e);
    }
  };

  const bring = async (cloud: CloudId, path: string, dir: boolean) => {
    if (!embedModelPath()) {
      Alert.alert('Falta el modelo de búsqueda', 'Se descarga al crear la primera biblioteca.', [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Ir', onPress: () => router.push('/biblioteca-nueva') },
      ]);
      return;
    }
    try {
      if ((await job('Trayendo desde la nube…', copyScript(cloud, path, dir))) === null) return;
      const name = path.split('/').pop() || CLOUDS.find((c) => c.id === cloud)!.label;
      const folder = new Directory(`file://${state.workspace}/${downloadDir(cloud, dir ? path : parentPath(path))}`);
      const files = localFiles(folder).filter((f) => dir || f.name === name);
      const library = dir ? name : name.replace(/\.[^.]+$/, '');
      const report = await useLibrary.getState().run((progress, stopped) => addFiles(files, library, progress, stopped));
      if (!report) Alert.alert('Hay otra lectura en marcha', 'Los archivos ya se descargaron; repite cuando termine.');
      else Alert.alert(`Biblioteca «${library}»`, useLibrary.getState().last.join('\n'));
    } catch (e) {
      fail(e);
    }
  };

  const logout = (cloud: CloudId) =>
    Alert.alert('Cerrar sesión', 'Se borra la llave guardada en la app. Lo ya descargado se queda.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Cerrar sesión', style: 'destructive', onPress: () => void job('Cerrando sesión…', logoutScript(cloud)).then(refresh).then(() => setOpen(null)).catch(fail) },
    ]);

  return (
    <Screen>
      <BackHeader title="Nubes" subtitle="Traer archivos de tu nube a una biblioteca" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 8 }}>
        {!state.installed ? (
          <T tone="muted">Hace falta Debian: instálalo en Menú → Terminal.</T>
        ) : (
          <>
            {busy ? (
              <Glass style={{ borderRadius: 18, padding: 12, gap: 8 }}>
                <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                  <ActivityIndicator />
                  <T size={13} style={{ flex: 1 }}>{busy}</T>
                </View>
                {link ? (
                  <>
                    <T size={12} tone="muted">Si Google te pide confirmar en el teléfono y el aviso no llega, toca en esa página «Probar otra manera» (o «Try another way») y usa un código.</T>
                    <Pressable onPress={() => void Linking.openURL(link)} accessibilityRole="button">
                      <T size={13} weight="semibold">Abrir otra vez la página de acceso</T>
                    </Pressable>
                    <Pressable onPress={() => void Clipboard.setStringAsync(link)} accessibilityRole="button">
                      <T size={13} weight="semibold">Copiar el enlace (para abrirlo en otro navegador)</T>
                    </Pressable>
                  </>
                ) : null}
                <Pressable onPress={() => cancel.current?.()} accessibilityRole="button">
                  <T size={13} weight="semibold">Cancelar</T>
                </Pressable>
              </Glass>
            ) : null}
            {open ? (
              <>
                <SectionLabel>{`${CLOUDS.find((c) => c.id === open.cloud)!.label} / ${open.path}`}</SectionLabel>
                <Group>
                  <Item first icon="back" title={open.path ? 'Subir un nivel' : 'Volver a las cuentas'} onPress={() => (busy ? undefined : open.path ? void browse(open.cloud, parentPath(open.path)) : setOpen(null))} />
                  {open.path ? <Item icon="down" title="Traer esta carpeta a una biblioteca" onPress={() => (busy ? undefined : void bring(open.cloud, open.path, true))} /> : null}
                  {open.entries.map((e) => (
                    <Item
                      key={`${e.dir}-${e.name}`}
                      icon={e.dir ? 'folder' : 'down'}
                      title={e.name}
                      subtitle={e.dir ? 'Carpeta' : 'Tocar para traerlo a una biblioteca'}
                      onPress={() => (busy ? undefined : e.dir ? void browse(open.cloud, joinPath(open.path, e.name)) : void bring(open.cloud, joinPath(open.path, e.name), false))}
                    />
                  ))}
                </Group>
              </>
            ) : (
              <>
                <Group>
                  {CLOUDS.map((c, i) => {
                    const on = connected?.includes(c.id);
                    return <Item key={c.id} first={i === 0} icon={on ? 'folder' : 'lock'} title={c.label} subtitle={on ? 'Conectada: tocar para ver las carpetas' : 'Tocar para iniciar sesión'} onPress={() => (busy ? undefined : void (on ? browse(c.id, '') : login(c.id)))} />;
                  })}
                </Group>
                {connected?.length ? (
                  <Group>
                    {connected.map((id, i) => (
                      <Item key={id} first={i === 0} icon="lock" title={`Cerrar sesión de ${CLOUDS.find((c) => c.id === id)!.label}`} onPress={() => (busy ? undefined : logout(id))} />
                    ))}
                  </Group>
                ) : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <T size={13} style={{ flex: 1 }}>Google Drive en solo lectura (vale para la próxima vez que inicies sesión)</T>
                  <Switch isSelected={readOnly} onSelectedChange={setReadOnly} />
                </View>
                <T size={11} tone="muted">Se usa rclone (MIT) dentro del Debian de la app. La llave de tu cuenta queda guardada ahí, sin cifrar, y los agentes que trabajen en ese Debian podrían leerla. Los archivos traídos quedan en la carpeta de trabajo, en «nubes».</T>
              </>
            )}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
