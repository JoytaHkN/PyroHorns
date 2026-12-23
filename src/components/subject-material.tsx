/** «Mi material» de una asignatura: subir lo que entrega la universidad y verlo unido a los temas. */
import { File, Paths } from 'expo-file-system';
import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import type { Subject } from '@/data/ciber';
import { embedModelPath, matchTopics, type Found } from '@/lib/doc-index';
import { errorSummary } from '@/lib/log';
import { excerpt, folderName } from '@/lib/materia';
import { ImportBar } from '@/components/import-bar';
import type { ImportProgress } from '@/lib/import-progress';
import { addMaterial } from '@/lib/materia-import';
import { pickDocuments } from '@/lib/pick';
import { useChat } from '@/store/chat';
import { useSettings } from '@/store/settings';
import { ApuntePanel, useApunte } from './estudio/apunte-panel';
import { Markdown } from './markdown';
import { Chip } from './premium';
import { T } from './text';
import { Alert } from '@/components/dialog';

export function SubjectMaterial({ subject }: { subject: Subject }) {
  const docs = useChat((s) => s.docs);
  const unread = useSettings((s) => s.unreadMaterial[subject.id]);
  const mine = useMemo(() => docs.filter((d) => d.library === subject.name && d.scope === 'notebook'), [docs, subject.name]);
  const apunte = useApunte(subject);
  const [load, setLoad] = useState<ImportProgress | null>(null);
  const status = load?.text ?? null;
  const [matches, setMatches] = useState<Found[][] | null>(null);
  const [all, setAll] = useState(false);
  const stop = useRef(false);
  const [reading, setReading] = useState<{ name: string; text: string } | null>(null);
  /** Lo que se pasó a texto (Packet Tracer, audios, fotos) se puede leer aquí; los PDF y Word, en su app. */
  const textFile = (name: string) => new File(Paths.document, 'materia', folderName(subject.name), name);
  const open = (name: string) => {
    if (reading?.name === name) return setReading(null);
    void textFile(name).text().then((text) => setReading({ name, text }), fail);
  };
  const fail = (e: unknown) => Alert.alert('No se pudo', e instanceof Error ? e.message : errorSummary(e));

  const ready = () => {
    if (embedModelPath()) return true;
    Alert.alert('Falta el modelo de búsqueda', 'Se descarga al crear la primera biblioteca.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Ir', onPress: () => router.push('/biblioteca-nueva') },
    ]);
    return false;
  };
  const join = async () => {
    setLoad({ text: 'Uniendo tu material con los temas…', fraction: null, file: 0, files: 0 });
    setMatches(await matchTopics(subject.name, subject.topics));
  };
  const upload = async () => {
    if (status || !ready()) return;
    try {
      const picked = await pickDocuments({ multiple: true });
      if (!picked.length) return;
      stop.current = false;
      setLoad({ text: 'Revisando los archivos…', fraction: 0, file: 0, files: picked.length });
      const files = picked.map((d) => ({ name: d.name, uri: d.uri, source: `${d.name}|${d.size}|${d.modified}`, stamp: `${d.size}:${d.modified}` }));
      const report = await addMaterial(subject.name, files, () => {}, () => stop.current, setLoad);
      if (report.unreadable.length) useSettings.getState().addUnreadMaterial(subject.id, report.unreadable.map((u) => u.name));
      if (!stop.current && report.added) await join();
      // Con internet (datos o wifi) se integra la clase en el apunte maestro y se complementa; sin él, queda pendiente en el botón.
      if (!stop.current && report.added) void apunte.arm(true, true);
      const lines = [
        `${report.added} añadidos${report.same ? `, ${report.same} ya estaban` : ''}.`,
        ...report.unreadable.slice(0, 5).map((u) => `\n${u.name}: ${u.why}`),
        ...(report.failed.length ? ['\nNo se pudieron leer:', ...report.failed.slice(0, 6)] : []),
      ];
      Alert.alert(stop.current ? 'Detenido' : 'Material de la asignatura', lines.join('\n'));
    } catch (e) {
      fail(e);
    } finally {
      setLoad(null);
    }
  };
  const ask = () => {
    useSettings.getState().setRagLibraries([subject.name]);
    useSettings.getState().setUseDocs(true);
    router.navigate('/chat');
  };

  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <Chip label="📎 Subir mi material" onPress={() => void upload()} />
        <Chip label="−" soft onPress={() => apunte.setClase(Math.max(1, apunte.clase - 1))} />
        <Chip label={`Clase ${apunte.clase}`} soft />
        <Chip label="+" soft onPress={() => apunte.setClase(Math.min(60, apunte.clase + 1))} />
        {mine.length ? (
          <>
            <Chip label="🔗 Ver por temas" soft onPress={() => (status || !ready() ? undefined : void join().catch(fail).finally(() => setLoad(null)))} />
            <Chip label="📝 Resumen y tarjetas" soft onPress={() => router.push({ pathname: '/cuadernos', params: { c: subject.name } })} />
            <Chip label="💬 Preguntarle" soft onPress={ask} />
          </>
        ) : null}
      </View>
      <ApuntePanel api={apunte} />
      {load ? <ImportBar text={load.text} fraction={load.fraction} file={load.file} files={load.files} onStop={() => (stop.current = true)} /> : null}
      {mine.length ? (
        <>
          <T size={12} tone="muted">{`Mi material (${mine.length})`}</T>
          {(all ? mine : mine.slice(0, 5)).map((d) =>
            textFile(d.name).exists ? (
              <View key={d.id} style={{ gap: 6 }}>
                <Chip label={`${reading?.name === d.name ? '▾' : '▸'} ${d.name}`} soft onPress={() => open(d.name)} />
                {reading?.name === d.name ? <Markdown text={reading.text} /> : null}
              </View>
            ) : (
              <T key={d.id} size={12} tone="muted">{`• ${d.name}`}</T>
            ),
          )}
          {mine.length > 5 ? <Chip label={all ? 'Ver menos' : 'Ver todo'} soft onPress={() => setAll((v) => !v)} /> : null}
        </>
      ) : (
        <T size={12} tone="muted">PDF, Word, PowerPoint, Packet Tracer (.pkt/.pka), texto, audios, videos, fotos de apuntes o un .zip con todo.</T>
      )}
      {/* Los que antes no se podían leer y ya entraron (por ejemplo, un .pka) dejan de aparecer. */}
      {unread?.some((n) => !mine.some((d) => d.name.startsWith(n))) ? (
        <T size={12} tone="muted">{`Sin leer (ábrelos con su programa): ${unread.filter((n) => !mine.some((d) => d.name.startsWith(n))).join(' · ')}`}</T>
      ) : null}
      {matches
        ? subject.topics.map((topic, i) => (
            <View key={topic} style={{ gap: 3 }}>
              <T size={13} weight="semibold">{topic}</T>
              {matches[i]?.length ? (
                matches[i]!.map((m, j) => (
                  <T key={j} size={12} selectable>{`«${excerpt(m.text)}» — ${m.doc}`}</T>
                ))
              ) : (
                <T size={12} tone="muted">Tu material todavía no trata este tema.</T>
              )}
            </View>
          ))
        : null}
    </View>
  );
}
