import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import { ScrollView, Share, TextInput, View } from 'react-native';
import { Glass } from '@/components/glass';
import { Group, Item } from '@/components/list';
import { Markdown } from '@/components/markdown';
import { Chip, GlassInput, Pill, SectionRow } from '@/components/premium';
import { DiaRapido, HoraRapida } from '@/components/dia-hora';
import { parseDay, parseTime } from '@/lib/events';
import { NotesGate } from '@/components/notas/bloqueo';
import { ColorPicker, useCardColor } from '@/components/notas/colores';
import { ChecklistEditor } from '@/components/notas/lista';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { backlinks, linksOf } from '@/lib/note-links';
import { BOARD, boardTag, moveToColumn, newSubpageTitle, parentTitle, subpages } from '@/lib/note-tools';
import { noteTitle } from '@/lib/notes';
import { firstUrl } from '@/lib/videos-descarga';
import { uid, useChat } from '@/store/chat';
import { useIncoming } from '@/store/incoming';
import { checklistText, labelCounts, quickReminders, record, redo, shareText, startHistory, toChecklist, undo, withKeep } from '@/lib/keep';
import { clearReminder, syncReminder } from '@/lib/keep-notice';
import { cuando as when } from '@/lib/fecha-amigable';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';
import type { AgendaItem, KeepMeta } from '@/types/chat';
import { Alert } from '@/components/dialog';

/** Una nota propia (F28-1): título, texto en Markdown y vista previa. Se guarda sola al salir. */
function NoteScreenInner() {
  const { id, incoming, lista } = useLocalSearchParams<{ id?: string; incoming?: string; lista?: string }>();
  const pal = usePalette();
  const existing = useChat((s) => s.items.find((i) => i.id === id && i.kind === 'note'));
  const items = useChat((s) => s.items);
  const save = useChat((s) => s.saveItem);
  const remove = useChat((s) => s.removeItem);
  // Texto que llegó de otra app: se muestra para que lo revises y lo guardes tú (S11); no se guarda solo.
  const shared = useRef(incoming ? useIncoming.getState().take() : null);
  const fromOutside = !!incoming;
  /** P118: el enlace web que trae lo compartido, para ofrecer «Descargar video». */
  const sharedUrl = firstUrl(shared.current);
  const [title, setTitle] = useState(existing?.title ?? '');
  const [body, setBody] = useState(existing?.text ?? shared.current ?? '');
  const [preview, setPreview] = useState(false);
  const [remDay, setRemDay] = useState('');
  const [remTime, setRemTime] = useState('09:00');
  const [remProblem, setRemProblem] = useState('');
  const noteId = useRef(existing?.id ?? uid());
  const [keep, setKeep] = useState<KeepMeta>(existing?.keep ?? (lista ? { list: [] } : {}));
  const [panel, setPanel] = useState<null | 'color' | 'etiquetas' | 'recordar'>(null);
  const [hist, setHist] = useState(() => startHistory(body));
  const lastEdit = useRef(0);
  const [labelInput, setLabelInput] = useState('');
  const bg = useCardColor(keep.color);
  const typing = (text: string) => {
    // Lo que se escribe seguido se deshace de a un bloque, no letra por letra.
    const merge = Date.now() - lastEdit.current < 900;
    lastEdit.current = Date.now();
    setHist((h) => record(h, text, merge));
    setBody(text);
  };

  const keepChanged = JSON.stringify(keep) !== JSON.stringify(existing?.keep ?? {});
  const dirty = title !== (existing?.title ?? '') || (!keep.list && body !== (existing?.text ?? '')) || keepChanged || (!existing && !!shared.current);
  const empty = !title.trim() && !body.trim() && !keep.list?.some((c) => c.text.trim());
  const state = useRef({ title, body, dirty, empty, keep, deleted: false, confirmed: false });
  state.current = { ...state.current, title, body, dirty, empty, keep };

  const commit = () => {
    const s = state.current;
    if (s.deleted || !s.dirty || s.empty || (fromOutside && !s.confirmed)) return;
    const now = Date.now();
    const list = s.keep.list?.filter((c) => c.text.trim());
    const base: AgendaItem = {
      id: noteId.current,
      kind: 'note',
      text: list ? checklistText(list) : s.body,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      ...(s.title.trim() ? { title: s.title.trim() } : {}),
    };
    const item = withKeep(base, list ? { ...s.keep, list } : s.keep, now);
    save(item);
    syncReminder(item, now);
  };

  // Guarda al salir de la pantalla, también con el botón «atrás» del teléfono.
  useEffect(() => () => commit(), []); // eslint-disable-line react-hooks/exhaustive-deps
  // Y al pasar a otro apartado desde el menú, que deja esta pantalla abierta detrás.
  useFocusEffect(useCallback(() => () => commit(), [])); // eslint-disable-line react-hooks/exhaustive-deps

  // F28-3: lo que enlaza esta nota y quién la enlaza, calculado con lo que se está escribiendo.
  const draft: AgendaItem = { id: noteId.current, kind: 'note', text: body, createdAt: existing?.createdAt ?? 0, ...(title.trim() ? { title: title.trim() } : {}) };
  const links = linksOf(items, draft);
  const mentions = noteTitle(draft) ? backlinks(items, draft) : [];

  const ownTitle = title.trim();
  const children = subpages(items, ownTitle);
  const parent = parentTitle(ownTitle);
  const parentNote = parent ? items.find((i) => i.kind === 'note' && i.title === parent) : undefined;
  const column = boardTag(body);

  /** Guarda lo escrito antes de ir a otra nota, para que sus enlaces y retroenlaces ya cuenten. */
  const openNote = (target: string) => {
    commit();
    router.push({ pathname: '/note', params: { id: target } });
  };
  const createLinked = (linkTitle: string) => {
    commit();
    const now = Date.now();
    const created = uid();
    save({ id: created, kind: 'note', title: linkTitle, text: '', createdAt: now, updatedAt: now });
    router.push({ pathname: '/note', params: { id: created } });
  };

  const patchKeep = (change: Partial<KeepMeta>) => setKeep((k) => ({ ...k, ...change }));
  const trashed = !!keep.trashed;
  const leave = (change: Partial<KeepMeta>) => {
    // Guarda con el cambio y sale (archivar, papelera, restaurar).
    state.current.keep = { ...state.current.keep, ...change };
    state.current.dirty = true;
    commit();
    state.current.deleted = true;
    router.back();
  };
  const toList = () => {
    if (keep.list) {
      // De lista a texto: un punto por línea.
      const text = keep.list.map((c) => c.text).join('\n');
      const { list: _gone, ...rest } = keep;
      void _gone;
      setKeep(rest);
      setBody(text);
      setHist(startHistory(text));
    } else {
      patchKeep({ list: toChecklist(body, uid) });
      setBody('');
    }
  };
  const toggleLabel = (label: string) => {
    const has = (keep.labels ?? []).some((l) => l.toLowerCase() === label.toLowerCase());
    patchKeep({ labels: has ? (keep.labels ?? []).filter((l) => l.toLowerCase() !== label.toLowerCase()) : [...(keep.labels ?? []), label] });
  };
  const addLabel = () => {
    const label = labelInput.trim();
    if (!label) return;
    if (!(keep.labels ?? []).some((l) => l.toLowerCase() === label.toLowerCase())) patchKeep({ labels: [...(keep.labels ?? []), label] });
    setLabelInput('');
  };
  const draftNote = (): AgendaItem => ({ id: noteId.current, kind: 'note', text: keep.list ? checklistText(keep.list) : body, createdAt: existing?.createdAt ?? 0, ...(title.trim() ? { title: title.trim() } : {}), keep });
  const askDelete = () => {
    Alert.alert('¿Borrar la nota?', 'No se puede deshacer.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: () => {
          state.current.deleted = true;
          if (existing) {
            clearReminder(existing);
            remove(existing.id);
          }
          router.back();
        },
      },
    ]);
  };

  return (
    <Screen keyboard>
      <BackHeader title={existing ? 'Nota' : 'Nueva nota'} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 56 }} keyboardShouldPersistTaps="handled">
        {trashed ? (
          <View style={{ gap: 8, borderRadius: 18, borderWidth: 1, borderColor: pal.line, padding: 12 }}>
            <T size={13}>Esta nota está en la papelera. Se borra sola a los 7 días.</T>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pill small primary label="Restaurar" onPress={() => leave({ trashed: 0 })} />
              <Pill small danger label="Borrar para siempre" onPress={askDelete} />
            </View>
          </View>
        ) : (
          <View style={{ gap: 8 }}>
            {/* P062: en filas que se acomodan al ancho (antes una franja que se deslizaba y los botones se perdían por la derecha). */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <Chip label={keep.pinned ? '📌 Fijada' : '📌 Fijar'} soft={!keep.pinned} onPress={() => patchKeep({ pinned: !keep.pinned })} />
              <Chip label="🎨 Color" soft={panel !== 'color'} onPress={() => setPanel(panel === 'color' ? null : 'color')} />
              <Chip label={keep.list ? '☑ Lista' : '☑ Hacer lista'} soft={!keep.list} onPress={toList} />
              <Chip label={keep.labels?.length ? `🏷 ${keep.labels.length}` : '🏷 Etiquetas'} soft={panel !== 'etiquetas'} onPress={() => setPanel(panel === 'etiquetas' ? null : 'etiquetas')} />
              <Chip label={keep.remind ? `⏰ ${when(keep.remind)}` : '⏰ Recordar'} soft={!keep.remind && panel !== 'recordar'} onPress={() => setPanel(panel === 'recordar' ? null : 'recordar')} />
              {!keep.list ? <Chip label="↶" soft onPress={() => (setBody(undo(hist).now), setHist(undo(hist)))} /> : null}
              {!keep.list ? <Chip label="↷" soft onPress={() => (setBody(redo(hist).now), setHist(redo(hist)))} /> : null}
              <Chip label="📋 Copiar" soft onPress={() => void Clipboard.setStringAsync(shareText(draftNote()))} />
              <Chip label="↗ Compartir" soft onPress={() => void Share.share({ message: shareText(draftNote()) })} />
              {existing || !empty ? <Chip label={keep.archived ? '📤 Desarchivar' : '📦 Archivar'} soft onPress={() => leave({ archived: !keep.archived })} /> : null}
              {existing ? <Chip label="🗑 Papelera" soft onPress={() => leave({ trashed: Date.now(), pinned: false })} /> : null}
            </View>
            {panel === 'color' ? <ColorPicker value={keep.color} onChange={(c) => patchKeep({ color: c ?? '' })} /> : null}
            {panel === 'etiquetas' ? (
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {[...new Map([...labelCounts(items).map((l) => l.label), ...(keep.labels ?? [])].map((l) => [l.toLowerCase(), l])).values()].map((l) => (
                    <Chip key={l} label={`${(keep.labels ?? []).some((x) => x.toLowerCase() === l.toLowerCase()) ? '✓ ' : ''}${l}`} soft={!(keep.labels ?? []).some((x) => x.toLowerCase() === l.toLowerCase())} onPress={() => toggleLabel(l)} />
                  ))}
                </View>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <TextInput value={labelInput} onChangeText={setLabelInput} onSubmitEditing={addLabel} placeholder="Etiqueta nueva" placeholderTextColor={pal.muted} accessibilityLabel="Etiqueta nueva" style={{ flex: 1, borderWidth: 1, borderColor: pal.line, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, color: pal.text, fontFamily: fonts.ui }} />
                  <Pill small label="Agregar" onPress={addLabel} />
                </View>
              </View>
            ) : null}
            {panel === 'recordar' ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {quickReminders(Date.now()).map((r) => (
                  <Chip key={r.id} label={r.label} soft={keep.remind !== r.at} onPress={() => (patchKeep({ remind: r.at }), setPanel(null))} />
                ))}
                {keep.remind ? <Chip label="Quitar aviso" soft onPress={() => (patchKeep({ remind: 0 }), clearReminder(draftNote()), setPanel(null))} /> : null}
                {/* Otro día y otra hora: antes solo había cuatro momentos fijos. */}
                <View style={{ width: '100%', gap: 8, marginTop: 6 }}>
                  <T size={12} tone="muted">Otro día y hora</T>
                  <GlassInput value={remDay} onChangeText={(v) => { setRemDay(v); setRemProblem(''); }} placeholder="dd/mm/aaaa" accessibilityLabel="Día del aviso" keyboardType="numeric" />
                  <DiaRapido value={remDay} onChange={(v) => { setRemDay(v); setRemProblem(''); }} />
                  <GlassInput value={remTime} onChangeText={(v) => { setRemTime(v); setRemProblem(''); }} placeholder="hh:mm" accessibilityLabel="Hora del aviso" keyboardType="numeric" />
                  <HoraRapida value={remTime} onChange={(v) => { setRemTime(v); setRemProblem(''); }} />
                  {remProblem ? <T size={12} tone="error">{remProblem}</T> : null}
                  <Pill small primary label="Poner este aviso" icon="check" onPress={() => {
                    const now = new Date();
                    const day = parseDay(remDay, now);
                    const time = parseTime(remTime);
                    if (day === null || time === null) return setRemProblem('Revisa el día (dd/mm/aaaa) y la hora (hh:mm).');
                    const at = day + time * 60_000;
                    if (at <= Date.now()) return setRemProblem('Ese momento ya pasó: elige uno futuro.');
                    setRemProblem('');
                    patchKeep({ remind: at });
                    setPanel(null);
                  }} />
                </View>
              </View>
            ) : null}
          </View>
        )}
        <View style={{ gap: 14, borderRadius: 24, padding: bg ? 12 : 0, backgroundColor: bg ?? 'transparent' }}>
        <GlassInput big value={title} onChangeText={setTitle} placeholder="Título" accessibilityLabel="Título de la nota" />
        {keep.list ? (
          <ChecklistEditor list={keep.list} onChange={(list) => patchKeep({ list })} />
        ) : preview ? (
          <Glass raised style={{ borderRadius: 24 }}>
            <View style={{ minHeight: 220, padding: 16 }}>{body.trim() ? <Markdown text={body} /> : <T tone="muted">Nada que ver todavía.</T>}</View>
          </Glass>
        ) : (
          <GlassInput
            value={body}
            onChangeText={typing}
            placeholder="Escribe aquí. Admite Markdown: # títulos, **negrita**, listas, [[enlaces a otras notas]]."
            accessibilityLabel="Texto de la nota"
            multiline
            autoFocus={!existing && !incoming && !shared.current}
            minHeight={240}
          />
        )}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {keep.list ? null : <Pill small label={preview ? 'Editar' : 'Vista previa'} icon={preview ? 'chat' : 'search'} onPress={() => setPreview((v) => !v)} />}
          {fromOutside && !existing ? (
            <Pill
              small
              primary
              label="Guardar nota"
              icon="check"
              onPress={() => {
                state.current.confirmed = true;
                commit();
                router.back();
              }}
            />
          ) : null}
          {fromOutside && !existing && sharedUrl ? (
            <Pill
              small
              label="Descargar video"
              icon="down"
              // P118: la nota sigue abierta detrás (sin guardar hasta que toques «Guardar nota»).
              onPress={() => router.push({ pathname: '/descargar-videos', params: { url: sharedUrl, t: String(Date.now()) } })}
            />
          ) : null}
        </View>

        <View style={{ gap: 8 }}>
          <SectionRow title="Tablero" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {BOARD.map((c) => (
              <Chip key={c.tag} label={column === c.tag ? `✓ ${c.label}` : c.label} soft={column !== c.tag} onPress={() => setBody((text) => moveToColumn(text, column === c.tag ? null : c.tag))} />
            ))}
          </View>
        </View>

        {ownTitle ? (
          <View style={{ gap: 8 }}>
            <SectionRow title="Páginas" />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {parentNote ? <Chip icon="back" label={parent!} onPress={() => openNote(parentNote.id)} /> : null}
              {children.map((child) => (
                <Chip key={child.id} icon="note" label={child.title!.slice(ownTitle.length + 3)} onPress={() => openNote(child.id)} />
              ))}
              <Chip icon="plus" soft label="Nueva subpágina" onPress={() => createLinked(newSubpageTitle(items, ownTitle))} />
            </View>
          </View>
        ) : null}

        {links.resolved.length || links.missing.length ? (
          <View style={{ gap: 8 }}>
            <SectionRow title="Enlaces" />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {links.resolved.map((target) => (
                <Chip key={target.id} icon="branch" label={noteTitle(target) || 'Sin título'} onPress={() => openNote(target.id)} />
              ))}
              {links.missing.map((missing) => (
                <Chip key={missing} icon="plus" soft label={`Crear «${missing}»`} onPress={() => createLinked(missing)} />
              ))}
            </View>
          </View>
        ) : null}
        {mentions.length ? (
          <View style={{ gap: 8 }}>
            <SectionRow title="Mencionada en" />
            <Group>
              {mentions.map((from, i) => (
                <Item key={from.id} first={i === 0} icon="branch" title={noteTitle(from) || 'Sin título'} onPress={() => openNote(from.id)} />
              ))}
            </Group>
          </View>
        ) : null}

        <T size={12} tone="muted" style={{ textAlign: 'center' }}>
          {fromOutside && !existing ? 'Llegó de otra app: revísalo y toca «Guardar nota». Si sales sin guardar, se descarta. ' : 'Se guarda sola al salir. '}
          Todo queda cifrado en este dispositivo. Enlaza otra nota con [[su título]].
        </T>
      </ScrollView>
    </Screen>
  );
}

export default function NoteScreen() {
  return (
    <NotesGate>
      <NoteScreenInner />
    </NotesGate>
  );
}
