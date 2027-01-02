/** Notas de un cuaderno (como las de NotebookLM): lo que guardaste de las respuestas y del estudio; una nota se puede volver fuente. */
import { avisarFaltaModeloBusqueda } from '@/lib/falta-busqueda';
import { File, Paths } from 'expo-file-system';
import { useState } from 'react';
import { View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Markdown } from '@/components/markdown';
import { Chip } from '@/components/premium';
import { T } from '@/components/text';
import { useUndo } from '@/components/use-undo';
import { embedModelPath } from '@/lib/doc-index';
import { errorSummary } from '@/lib/log';
import { addMaterial } from '@/lib/materia-import';
import { useChat } from '@/store/chat';

/** Las notas que pertenecen a este cuaderno: las guardadas desde su chat y desde su estudio. */
export const notesOf = (items: ReturnType<typeof useChat.getState>['items'], name: string) =>
  items.filter((i) => i.kind === 'note' && (i.title ?? '').startsWith(`${name}: `) && /#(cuaderno|estudio)\b/.test(i.text)).sort((a, b) => (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt));

export function NotebookNotes({ library, name }: { library: string; name: string }) {
  const items = useChat((s) => s.items);
  const undo = useUndo();
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mine = notesOf(items, name);

  const toSource = async (id: string) => {
    const note = mine.find((n) => n.id === id);
    if (!note || busy) return;
    if (!embedModelPath()) return avisarFaltaModeloBusqueda();
    setBusy(true);
    try {
      const fileName = `${(note.title ?? 'Nota').replace(/[\\/:*?"<>|]+/g, ' ').trim()}.txt`;
      const file = new File(Paths.cache, `nota-${note.id}.txt`);
      await file.write(note.text.replace(/\n\n#(cuaderno|estudio)\s*$/, ''));
      const report = await addMaterial(library, [{ name: fileName, uri: file.uri, source: `nota:${note.id}`, stamp: String(note.updatedAt ?? note.createdAt) }], () => {}, () => false);
      Alert.alert('Nota convertida', report.added ? 'Ahora es una fuente del cuaderno: el chat también la usa.' : report.same ? 'Ya era una fuente.' : report.failed.join('\n') || 'No se pudo.');
    } catch (e) {
      Alert.alert('No se pudo', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setBusy(false);
    }
  };

  if (!mine.length) return <T size={13} tone="muted">Aquí van las respuestas y los materiales que guardes con «Guardar en notas». También quedan en tu app de Notas.</T>;
  return (
    <View style={{ gap: 10 }}>
      {mine.map((n) => (
        <Glass key={n.id} raised style={{ borderRadius: 18, padding: 12, gap: 8 }}>
          <T weight="semibold" size={14}>{(n.title ?? '').slice(name.length + 2)}</T>
          {open === n.id ? <Markdown text={n.text.replace(/\n\n#(cuaderno|estudio)\s*$/, '')} /> : <T size={12} tone="muted" numberOfLines={3}>{n.text.replace(/[#*]/g, '').slice(0, 220)}</T>}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            <Chip label={open === n.id ? 'Cerrar' : 'Leer'} onPress={() => setOpen(open === n.id ? null : n.id)} />
            <Chip label={busy ? 'Convirtiendo…' : 'Convertir en fuente'} soft onPress={() => void toSource(n.id)} />
            <Chip label="Borrar" soft onPress={() => (setOpen(null), undo('Nota borrada', useChat.getState().removeItem(n.id)))} />
          </View>
        </Glass>
      ))}
    </View>
  );
}
