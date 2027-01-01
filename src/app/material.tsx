import { Directory, File, Paths } from 'expo-file-system';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { Glass } from '@/components/glass';
import { Group, Item, SectionLabel } from '@/components/list';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { MATERIAL, MATERIAL_LINKS, type Material } from '@/data/material';
import { MATERIAL_BYTES, MATERIAL_FILES } from '@/data/material-files';
import { addFiles, embedModelPath, type Picked } from '@/lib/doc-index';
import { errorSummary } from '@/lib/log';
import { localName, rawUrl, webUrl } from '@/lib/material';
import { useLibrary } from '@/store/library';
import { Alert } from '@/components/dialog';
import { Spinner } from '@/components/spinner';

/** Material abierto de otros repositorios: se baja cuando lo pides y queda como cuaderno para estudiar. */
export default function MaterialScreen() {
  const [busy, setBusy] = useState<string | null>(null);
  const stop = useRef(false);
  const progress = useLibrary((s) => s.progress);

  const bring = async (m: Material) => {
    if (busy) return;
    if (!embedModelPath()) {
      Alert.alert('Falta el modelo de búsqueda', 'Se descarga al crear la primera biblioteca.', [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Ir', onPress: () => router.push('/biblioteca-nueva') },
      ]);
      return;
    }
    stop.current = false;
    try {
      const folder = new Directory(Paths.document, 'material', m.id);
      folder.create({ idempotent: true, intermediates: true });
      const paths = MATERIAL_FILES[m.id]!;
      const files: Picked[] = [];
      for (const [i, path] of paths.entries()) {
        if (stop.current) return;
        setBusy(`Descargando ${i + 1} de ${paths.length}…`);
        const name = localName(path);
        const file = new File(folder, name);
        // Lo ya bajado no se vuelve a pedir: así se puede seguir tras un corte.
        if (!file.exists) {
          const response = await fetch(rawUrl(m, path));
          if (!response.ok) throw new Error(`GitHub respondió ${response.status} al pedir ${name}.`);
          await file.write(await response.text());
        }
        files.push({ name, uri: file.uri, source: file.uri, stamp: m.commit });
      }
      setBusy('Preparando el cuaderno…');
      const report = await useLibrary.getState().run((done, stopped) => addFiles(files, m.label, done, stopped));
      if (!report) Alert.alert('Hay otra lectura en marcha', 'Los archivos ya están descargados; repite cuando termine.');
      else Alert.alert(m.label, useLibrary.getState().last.join('\n'), [{ text: 'Cerrar', style: 'cancel' }, { text: 'Estudiar', onPress: () => router.push({ pathname: '/cuadernos', params: { c: m.label } }) }]);
    } catch (e) {
      Alert.alert('No se pudo traer', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen>
      <BackHeader title="Material abierto" subtitle="Cursos y guías libres para tus cuadernos" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
        {busy ? (
          <Glass style={{ borderRadius: 18, padding: 12, flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <Spinner />
            <T size={13} style={{ flex: 1 }}>{progress ? `Leyendo ${progress.done} de ${progress.total}: ${progress.name}` : busy}</T>
            <Pill small label="Detener" onPress={() => { stop.current = true; useLibrary.getState().stop(); }} />
          </Glass>
        ) : null}
        {MATERIAL.map((m) => (
          <Glass key={m.id} style={{ borderRadius: 18, padding: 14, gap: 6 }}>
            <T weight="semibold">{m.label}</T>
            <T size={13}>{m.what}</T>
            <T size={11} tone="muted">{`En ${m.language} · ${Math.round(MATERIAL_BYTES[m.id]! / 1024)} KB · ${m.license} · ${m.author} (${m.repo})`}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Pill small primary label="Traer como cuaderno" onPress={() => void bring(m)} />
              <Pressable hitSlop={8} onPress={() => void Linking.openURL(webUrl(m))} accessibilityRole="link" style={{ padding: 6 }}>
                <T size={13}>Ver en la web</T>
              </Pressable>
            </View>
          </Glass>
        ))}
        <T size={11} tone="muted">Leer un curso entero para poder buscar en él tarda varios minutos y gasta batería.</T>
        <SectionLabel>Solo enlaces</SectionLabel>
        <Group>
          {MATERIAL_LINKS.map((l, i) => (
            <Item key={l.url} first={i === 0} icon="globe" title={l.label} onPress={() => void Linking.openURL(l.url)} />
          ))}
        </Group>
      </ScrollView>
    </Screen>
  );
}
