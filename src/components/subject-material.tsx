/** «Mi material» de una asignatura: subir lo que entrega la universidad y verlo unido a los temas. */
import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import type { Subject } from '@/data/ciber';
import { embedModelPath, matchTopics, type Found } from '@/lib/doc-index';
import { errorSummary } from '@/lib/log';
import { excerpt } from '@/lib/materia';
import { addMaterial } from '@/lib/materia-import';
import { pickDocuments } from '@/lib/pick';
import { useChat } from '@/store/chat';
import { useSettings } from '@/store/settings';
import { Chip } from './premium';
import { T } from './text';

export function SubjectMaterial({ subject }: { subject: Subject }) {
  const docs = useChat((s) => s.docs);
  const unread = useSettings((s) => s.unreadMaterial[subject.id]);
  const mine = useMemo(() => docs.filter((d) => d.library === subject.name), [docs, subject.name]);
  const [status, setStatus] = useState<string | null>(null);
  const [matches, setMatches] = useState<Found[][] | null>(null);
  const [all, setAll] = useState(false);
  const stop = useRef(false);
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
    setStatus('Uniendo tu material con los temas…');
    setMatches(await matchTopics(subject.name, subject.topics));
  };
  const upload = async () => {
    if (status || !ready()) return;
    try {
      const picked = await pickDocuments({ multiple: true });
      if (!picked.length) return;
      stop.current = false;
      setStatus('Revisando los archivos…');
      const files = picked.map((d) => ({ name: d.name, uri: d.uri, source: `${d.name}|${d.size}|${d.modified}`, stamp: `${d.size}:${d.modified}` }));
      const report = await addMaterial(subject.name, files, setStatus, () => stop.current);
      if (report.unreadable.length) useSettings.getState().addUnreadMaterial(subject.id, report.unreadable.map((u) => u.name));
      if (!stop.current && report.added) await join();
      const lines = [
        `${report.added} añadidos${report.same ? `, ${report.same} ya estaban` : ''}.`,
        ...report.unreadable.slice(0, 5).map((u) => `\n${u.name}: ${u.why}`),
        ...(report.failed.length ? ['\nNo se pudieron leer:', ...report.failed.slice(0, 6)] : []),
      ];
      Alert.alert(stop.current ? 'Detenido' : 'Material de la asignatura', lines.join('\n'));
    } catch (e) {
      fail(e);
    } finally {
      setStatus(null);
    }
  };
  const ask = () => {
    useSettings.getState().setRagLibraries([subject.name]);
    useSettings.getState().setUseDocs(true);
    router.push('/chat');
  };

  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <Chip label="📎 Subir mi material" onPress={() => void upload()} />
        {mine.length ? (
          <>
            <Chip label="🔗 Ver por temas" soft onPress={() => (status || !ready() ? undefined : void join().catch(fail).finally(() => setStatus(null)))} />
            <Chip label="📝 Resumen y tarjetas" soft onPress={() => router.push({ pathname: '/estudio', params: { library: subject.name } })} />
            <Chip label="💬 Preguntarle" soft onPress={ask} />
          </>
        ) : null}
      </View>
      {status ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <ActivityIndicator />
          <T size={12} style={{ flex: 1 }}>{status}</T>
          <Chip label="Detener" onPress={() => (stop.current = true)} />
        </View>
      ) : null}
      {mine.length ? (
        <>
          <T size={12} tone="muted">{`Mi material (${mine.length}): ${(all ? mine : mine.slice(0, 5)).map((d) => d.name).join(' · ')}`}</T>
          {mine.length > 5 ? <Chip label={all ? 'Ver menos' : 'Ver todo'} soft onPress={() => setAll((v) => !v)} /> : null}
        </>
      ) : (
        <T size={12} tone="muted">PDF, Word, PowerPoint, texto, audios, videos, fotos de apuntes o un .zip con todo.</T>
      )}
      {unread?.length ? <T size={12} tone="muted">{`Sin leer (ábrelos con su programa): ${unread.join(' · ')}`}</T> : null}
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
