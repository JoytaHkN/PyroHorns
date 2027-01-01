import { router } from 'expo-router';
import { Directory, File } from 'expo-file-system';
import { useEffect } from 'react';
import { Switch } from 'heroui-native';
import { DiaRapido, HoraRapida } from '@/components/dia-hora';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Glass } from '@/components/glass';
import { Group, Item } from '@/components/list';
import { EmptyState, GlassInput, Pill, SectionRow } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { applyFeed, feedName, feedPrefix, feedUrl, getFeeds, readFeed, saveFeeds, type Feed } from '@/lib/calendar-feeds';
import { parseIcs, toAgenda, toIcs } from '@/lib/ics';
import { pickDocuments } from '@/lib/pick';
import { eventFields, eventRange, formatDay, formatEventTime, groupByDay } from '@/lib/events';
import { uid, useChat } from '@/store/chat';
import { useSettings } from '@/store/settings';
import type { AgendaEvent } from '@/types/chat';
import { Alert } from '@/components/dialog';

interface Form {
  id?: string;
  title: string;
  day: string;
  time: string;
  minutes: string;
  allDay: boolean;
  notes: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
const blank = (): Form => {
  const now = new Date();
  return { title: '', day: `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`, time: '', minutes: '60', allDay: false, notes: '' };
};

/** Agenda propia (F28-2): eventos cifrados en el teléfono. El asistente la usa si se elige en Perfil → Asistente y automatización → Apps predeterminadas. */
export default function Events() {
  const events = useChat((s) => s.events);
  const save = useChat((s) => s.saveEvent);
  const remove = useChat((s) => s.removeEvent);
  const agendaApp = useSettings((s) => s.agendaApp);
  const [form, setForm] = useState<Form | null>(null);
  const [feeds, setFeeds] = useState<Feed[]>([]);
  const [link, setLink] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState('');
  const now = new Date();
  const groups = groupByDay(events, now);
  const sync = async (list: Feed[]) => {
    setSyncing(true);
    let changed = 0;
    let failed = '';
    for (const f of list) {
      try {
        const current = useChat.getState().events;
        const diff = applyFeed(current, await readFeed(f.url, Date.now()), f.url);
        diff.save.forEach((e) => save(e));
        diff.drop.forEach((id) => remove(id));
        changed += diff.save.length + diff.drop.length;
      } catch (e) {
        failed = `${feedName(f.url)}: ${e instanceof Error ? e.message : 'no se pudo actualizar'}`;
      }
    }
    setNote(failed || `Calendarios al día (${changed} cambios).`);
    setSyncing(false);
  };
  useEffect(() => {
    void getFeeds().then((list) => {
      setFeeds(list);
      if (list.length) void sync(list);
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const subscribe = async () => {
    const url = feedUrl(link);
    if (!url) return setNote('Pega el enlace secreto en formato iCal (.ics) que empieza con https:// o webcal://.');
    const list = [...feeds.filter((f) => f.url !== url), { url, name: feedName(url) }];
    await saveFeeds(list);
    setFeeds(list);
    setLink('');
    await sync([{ url, name: feedName(url) }]);
  };
  const unsubscribe = async (url: string) => {
    const list = feeds.filter((f) => f.url !== url);
    await saveFeeds(list);
    setFeeds(list);
    events.filter((e) => e.id.startsWith(feedPrefix(url))).forEach((e) => remove(e.id));
  };
  const importIcs = async () => {
    try {
      let total = 0;
      for (const f of await pickDocuments({ multiple: true })) {
        if (f.size > 3_000_000) continue;
        const list = toAgenda(parseIcs(await new File(f.uri).text()), f.name, Date.now());
        list.forEach((e) => save(e));
        total += list.length;
      }
      setNote(total ? `${total} eventos importados.` : 'No encontré eventos en lo que elegiste.');
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'No se pudo importar.');
    }
  };
  const exportIcs = async () => {
    try {
      const folder = await Directory.pickDirectoryAsync();
      await folder.createFile('pyrohorns-agenda.ics', 'text/calendar').write(toIcs(events, Date.now()));
      setNote(`Guardado «pyrohorns-agenda.ics» en «${folder.name}». Ábrelo desde Google Calendar, Outlook o cualquier calendario.`);
    } catch (e) {
      if (!/cancel/i.test(String(e))) setNote(e instanceof Error ? e.message : 'No se pudo exportar.');
    }
  };
  const patch = (p: Partial<Form>) => setForm((f) => (f ? { ...f, ...p } : f));

  const edit = (e: AgendaEvent) => {
    setProblem('');
    setForm({ id: e.id, title: e.title, ...eventFields(e), allDay: !!e.allDay, notes: e.notes ?? '' });
  };

  // El aviso sale en ventana: con el formulario largo, el texto de abajo empujaba «Guardar» y «Cancelar» fuera de la pantalla.
  const fail = (text: string) => {
    setProblem(text);
    Alert.alert('Revisa el evento', text);
  };
  const commit = (force = false) => {
    if (!form) return;
    if (!form.title.trim()) return fail('Escribe el título.');
    const range = eventRange(form.day, form.time, form.minutes, form.allDay, new Date());
    if (!range) return fail('Revisa el día (dd/mm/aaaa) y la hora (hh:mm), o marca «Todo el día».');
    if (!force && range.start < Date.now() - 60_000) {
      return Alert.alert('Ese momento ya pasó', 'La fecha y la hora ya pasaron. Revísalas si no era a propósito.', [
        { text: 'Revisar', style: 'cancel' },
        { text: 'Guardar igual', onPress: () => commit(true) },
      ]);
    }
    const old = events.find((e) => e.id === form.id);
    save({
      id: form.id ?? uid(),
      title: form.title.trim(),
      start: range.start,
      end: range.end,
      ...(range.allDay ? { allDay: true } : {}),
      ...(form.notes.trim() ? { notes: form.notes.trim() } : {}),
      createdAt: old?.createdAt ?? Date.now(),
    });
    setForm(null);
    setProblem('');
  };

  const askDelete = () => {
    if (!form?.id) return;
    const id = form.id;
    Alert.alert('¿Borrar el evento?', 'No se puede deshacer.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: () => {
          remove(id);
          setForm(null);
        },
      },
    ]);
  };

  return (
    <Screen keyboard>
      <BackHeader title="Eventos de PyroHorns" subtitle="Tu agenda propia, cifrada en el teléfono" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 56 }} keyboardShouldPersistTaps="handled">
        {form ? (
          <View style={{ gap: 14 }}>
            <GlassInput big value={form.title} onChangeText={(title) => patch({ title })} placeholder="Título del evento" accessibilityLabel="Título del evento" />
            <Glass raised style={{ borderRadius: 24 }}>
              <View style={{ padding: 16, gap: 14 }}>
                <GlassInput label="Día" value={form.day} onChangeText={(day) => patch({ day })} placeholder="dd/mm/aaaa" accessibilityLabel="Día" keyboardType="numeric" />
                <DiaRapido value={form.day} onChange={(day) => patch({ day })} />
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <T weight="semibold">Todo el día</T>
                  <Switch isSelected={form.allDay} onSelectedChange={(allDay) => patch({ allDay })} />
                </View>
                {form.allDay ? null : (
<>
                  <View style={{ flexDirection: 'row', gap: 12 }}>
                    <View style={{ flex: 1 }}>
                      <GlassInput label="Hora" value={form.time} onChangeText={(time) => patch({ time })} placeholder="hh:mm" accessibilityLabel="Hora" keyboardType="numeric" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <GlassInput label="Duración (minutos)" value={form.minutes} onChangeText={(minutes) => patch({ minutes })} placeholder="60" accessibilityLabel="Duración en minutos" keyboardType="number-pad" />
                    </View>
                  </View>
                  <HoraRapida value={form.time} onChange={(time) => patch({ time })} />
</>
                )}
              </View>
            </Glass>
            <GlassInput label="Notas" value={form.notes} onChangeText={(notes) => patch({ notes })} placeholder="Opcional" accessibilityLabel="Notas del evento" multiline minHeight={90} />
            {problem ? <T size={13} tone="error">{problem}</T> : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              <Pill primary label="Guardar" icon="check" onPress={commit} />
              <Pill label="Cancelar" onPress={() => setForm(null)} />
              {form.id ? <Pill danger label="Borrar" icon="trash" onPress={askDelete} /> : null}
            </View>
          </View>
        ) : (
          <>
            <Pill primary label="Nuevo evento" icon="plus" onPress={() => { setProblem(''); setForm(blank()); }} />
            <Group>
              <Item first icon="down" title="Importar archivo .ics" subtitle="De Google, Outlook, Apple o cualquier calendario" onPress={() => void importIcs()} />
              <Item icon="share" title="Exportar mis eventos (.ics)" subtitle="Para abrirlos en otro calendario" onPress={() => void exportIcs()} />
            </Group>
            <SectionRow title="Calendarios conectados" />
            <T size={12} tone="muted">
              En Google Calendar: ajustes del calendario → «Dirección secreta en formato iCal». En Outlook: calendario publicado (.ics). Se actualizan al abrir esta pantalla.
            </T>
            <GlassInput value={link} onChangeText={setLink} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="Pega aquí el enlace .ics" accessibilityLabel="Enlace del calendario" />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pill primary small label={syncing ? 'Actualizando…' : 'Conectar'} icon="plus" onPress={() => void subscribe()} />
              {feeds.length ? <Pill small label="Actualizar ahora" onPress={() => void sync(feeds)} /> : null}
            </View>
            {feeds.map((f) => (
              <View key={f.url} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <T size={13} style={{ flex: 1 }} numberOfLines={1}>{f.name}</T>
                <Pressable onPress={() => void unsubscribe(f.url)} accessibilityRole="button" accessibilityLabel={`Quitar ${f.name}`} hitSlop={8}>
                  <T size={13} tone="muted">Quitar</T>
                </Pressable>
              </View>
            ))}
            {note ? <T size={12} tone="muted">{note}</T> : null}
            {groups.length === 0 ? (
              <EmptyState icon="calendar" title="Sin eventos próximos" text="Crea uno o pídelo en el chat: «agenda dentista mañana a las 10»." />
            ) : (
              groups.map((g) => (
                <View key={g.day} style={{ gap: 8 }}>
                  <SectionRow title={formatDay(g.day, now)} />
                  <Group>
                    {g.events.map((e, i) => (
                      <Item key={e.id} first={i === 0} icon="calendar" title={e.title} subtitle={`${formatEventTime(e)}${e.notes ? ` · ${e.notes}` : ''}`} onPress={() => edit(e)} />
                    ))}
                  </Group>
                </View>
              ))
            )}
            <Glass raised style={{ borderRadius: 22 }}>
              <View style={{ padding: 14, gap: 8 }}>
                <T size={13} tone="muted">
                  {agendaApp === 'pyrohorns'
                    ? 'El asistente guarda y lee tus eventos aquí, cifrados en el teléfono.'
                    : 'El asistente sigue usando el Calendario del teléfono. Para que use esta agenda elige «PyroHorns» en Agenda, dentro de Apps predeterminadas.'}
                </T>
                <View style={{ flexDirection: 'row' }}>
                  <Pill small label="Apps predeterminadas" icon="gear" onPress={() => router.push('/defaults')} />
                </View>
              </View>
            </Glass>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
