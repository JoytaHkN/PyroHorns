import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Card, TextField } from '@/components/finanzas/ui';
import { ModeloPicker } from '@/components/materia-drive/modelo';
import { Chip } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { MALLA } from '@/data/ciber';
import { ARTIFACTS, type ArtifactId } from '@/lib/estudio';
import { runJob } from '@/lib/linux-job';
import { errorSummary } from '@/lib/log';
import { conditions, maybeAutoSync, refreshNotice } from '@/lib/materia-auto';
import { folderIdFrom, keyOf, type Mode } from '@/lib/materia-nube';
import { AUTO_KINDS, DEFAULT_KINDS, syncLink, syncing } from '@/lib/materia-sync';
import { connectedClouds, statusScript } from '@/lib/nubes';
import { useMateriaNube, type DriveLink } from '@/store/materia-nube';
import { Spinner } from '@/components/spinner';

const SUBJECTS = MALLA.flatMap((b) => b.subjects.map((s) => s.name));

/** Materia desde Drive: una carpeta que la app mira (solo lectura), agrega a tus asignaturas y de la que crea material extra aparte. */
export default function MateriaDrive() {
  const { auto } = useLocalSearchParams<{ auto?: string }>();
  const links = useMateriaNube((s) => s.links);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const [form, setForm] = useState(false);
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const [mode, setMode] = useState<Mode>('subcarpetas');
  const [library, setLibrary] = useState('');
  const [kinds, setKinds] = useState<ArtifactId[]>(DEFAULT_KINDS);
  const [modelId, setModelId] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const control = useRef<AbortController | null>(null);
  const cancelJob = useRef<(() => void) | null>(null);
  const stopped = useRef(false);

  useEffect(() => {
    void runJob(statusScript(), false, 'Mirando tus cuentas…').then((r) => setConnected(connectedClouds(r.output).includes('drive')), () => setConnected(false));
  }, []);
  // El aviso de la noche abre esto: si el teléfono carga, se revisa solo.
  useEffect(() => {
    if (auto === '1') void maybeAutoSync(true);
  }, [auto]);

  const suggestions = useMemo(() => {
    const q = library.trim().toLowerCase();
    return q && !SUBJECTS.some((s) => s.toLowerCase() === q) ? SUBJECTS.filter((s) => s.toLowerCase().includes(q)).slice(0, 5) : [];
  }, [library]);

  const fail = (e: unknown) => Alert.alert('No se pudo', e instanceof Error ? e.message : errorSummary(e));
  const toggle = (k: ArtifactId) => setKinds((list) => (list.includes(k) ? list.filter((x) => x !== k) : [...list, k]));

  const save = () => {
    const folderId = folderIdFrom(text);
    if (!folderId) return Alert.alert('Enlace', 'Pega el enlace de la carpeta de Google Drive (el que dice «drive.google.com/drive/folders/…»).');
    if (mode === 'una' && !library.trim()) return Alert.alert('Asignatura', 'Escribe la asignatura donde va todo (o elige «Una carpeta por asignatura»).');
    if (!kinds.length) return Alert.alert('Material extra', 'Elige al menos una cosa para generar.');
    const key = keyOf(folderId);
    if (useMateriaNube.getState().links.some((l) => l.key === key)) return Alert.alert('Ya está', 'Esa carpeta ya está en la lista.');
    useMateriaNube.getState().add({ name: name.trim() || 'Mi materia', folderId, key, mode, library: library.trim() || 'Mi materia', generators: kinds, modelId, auto: false });
    setForm(false);
    setText('');
    setName('');
  };

  const run = async (link: DriveLink) => {
    if (syncing()) return;
    stopped.current = false;
    control.current = new AbortController();
    setWorking(link.id);
    setStatus('Preparando…');
    try {
      const fresh = useMateriaNube.getState().links.find((l) => l.id === link.id) ?? link;
      const report = await syncLink(fresh, { status: setStatus, stopped: () => stopped.current, signal: control.current.signal, onCancel: (c) => (cancelJob.current = c) });
      useMateriaNube.getState().patch(link.id, { report: `${new Date().toLocaleString('es-CL')}\n${report}` });
    } catch (e) {
      useMateriaNube.getState().patch(link.id, { report: `${new Date().toLocaleString('es-CL')}\nNo se pudo: ${errorSummary(e)}` });
      fail(e);
    } finally {
      setWorking(null);
      setStatus(null);
    }
  };
  const stop = () => {
    stopped.current = true;
    control.current?.abort();
    cancelJob.current?.();
  };

  return (
    <Screen>
      <BackHeader title="Materia desde Drive" subtitle="Tu carpeta, en solo lectura, y material extra aparte" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {connected === false ? (
          <Card title="Primero conecta Google Drive">
            <T size={13}>Entra a Nubes, activa «Google Drive en solo lectura» e inicia sesión. Con solo lectura la app no puede cambiar ni borrar nada de tu Drive.</T>
            <Chip label="Ir a Nubes" onPress={() => router.push('/nubes')} />
          </Card>
        ) : null}

        {working ? (
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Spinner />
              <T size={13} style={{ flex: 1 }}>{status}</T>
            </View>
            <Chip label="Detener" onPress={stop} />
          </Card>
        ) : null}

        {links.map((l) => (
          <Card key={l.id} title={l.name}>
            <T size={12} tone="muted">{`${l.mode === 'una' ? `Todo en «${l.library}»` : 'Cada subcarpeta es una asignatura'} · ${l.generators.map((g) => ARTIFACTS.find((a) => a.id === g)?.label.toLowerCase()).join(', ')}`}</T>
            <T size={12} tone="muted">{l.last ? `Última revisión: ${new Date(l.last).toLocaleString('es-CL')} · ${Object.keys(l.seen).length} archivos` : 'Todavía no se revisa.'}</T>
            {l.report ? <T size={12} selectable>{l.report}</T> : null}
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              <Chip label="Revisar ahora" onPress={() => (working ? undefined : void run(l))} />
              <Chip label={l.auto ? '🔁 Sola: sí' : '🔁 Sola: no'} soft={!l.auto} onPress={() => (useMateriaNube.getState().patch(l.id, { auto: !l.auto }), refreshNotice())} />
              <Chip label="Ajustes" soft onPress={() => setEditing(editing === l.id ? null : l.id)} />
              <Chip label="Quitar" soft onPress={() => Alert.alert('Quitar la carpeta', 'Se deja de vigilar. No se borra nada de tu Drive ni lo que ya agregaste o generó la app.', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Quitar', style: 'destructive', onPress: () => (useMateriaNube.getState().remove(l.id), refreshNotice()) }])} />
            </View>
            {l.auto ? <T size={11} tone="muted">Trabaja sola cuando el teléfono carga (con wifi o con datos), y avisa a las 22:00 para que lo dejes cargando.</T> : null}
            {editing === l.id ? (
              <View style={{ gap: 8 }}>
                <T size={12} weight="semibold">Qué generar</T>
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                  {AUTO_KINDS.map((k) => {
                    const a = ARTIFACTS.find((x) => x.id === k)!;
                    const on = l.generators.includes(k);
                    return <Chip key={k} label={`${a.emoji} ${a.label}`} soft={!on} onPress={() => useMateriaNube.getState().patch(l.id, { generators: on ? l.generators.filter((x) => x !== k) : [...l.generators, k] })} />;
                  })}
                </View>
                <T size={12} weight="semibold">Con qué modelo</T>
                <ModeloPicker value={l.modelId} onChange={(id) => useMateriaNube.getState().patch(l.id, { modelId: id })} />
              </View>
            ) : null}
          </Card>
        ))}

        {form ? (
          <Card title="Agregar una carpeta">
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <View style={{ flex: 1 }}>
                <TextField value={text} onChange={setText} placeholder="https://drive.google.com/drive/folders/…" />
              </View>
              <Chip label="Pegar" soft onPress={() => void Clipboard.getStringAsync().then(setText)} />
            </View>
            <TextField value={name} onChange={setName} placeholder="Nombre (por ejemplo, Mi carrera)" />
            <T size={12} weight="semibold">Dónde va lo que traiga</T>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              <Chip label="Una carpeta por asignatura" soft={mode !== 'subcarpetas'} onPress={() => setMode('subcarpetas')} />
              <Chip label="Todo en una asignatura" soft={mode !== 'una'} onPress={() => setMode('una')} />
            </View>
            <TextField value={library} onChange={setLibrary} placeholder={mode === 'una' ? 'Asignatura (por ejemplo, Redes 1)' : 'Para los archivos sueltos (opcional)'} />
            {suggestions.map((s) => (
              <Chip key={s} label={s} soft onPress={() => setLibrary(s)} />
            ))}
            <T size={11} tone="muted">{mode === 'subcarpetas' ? 'Cada subcarpeta de primer nivel va a la asignatura que se llame igual o parecido; si no hay, se crea una con el nombre de la carpeta.' : 'Todo lo que haya en la carpeta se une a esa asignatura.'}</T>
            <T size={12} weight="semibold">Qué generar por cada documento</T>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {AUTO_KINDS.map((k) => {
                const a = ARTIFACTS.find((x) => x.id === k)!;
                return <Chip key={k} label={`${a.emoji} ${a.label}`} soft={!kinds.includes(k)} onPress={() => toggle(k)} />;
              })}
            </View>
            <T size={12} weight="semibold">Con qué modelo</T>
            <ModeloPicker value={modelId} onChange={setModelId} />
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <Chip label="Guardar" onPress={save} />
              <Chip label="Cancelar" soft onPress={() => setForm(false)} />
            </View>
          </Card>
        ) : (
          <Chip label="➕ Agregar una carpeta de Drive" onPress={() => setForm(true)} />
        )}

        <T size={11} tone="muted">
          {`Lo que genera queda en el Cuaderno de cada asignatura, marcado como automático; tus archivos y el Drive no se tocan. Se revisa a mano con «Revisar ahora» o sola cuando el teléfono está cargando${conditions().ok ? " (ahora mismo sí lo está)" : ""}.`}
        </T>
      </ScrollView>
    </Screen>
  );
}
