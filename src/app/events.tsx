import { router } from 'expo-router';
import { Switch } from 'heroui-native';
import { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { Glass } from '@/components/glass';
import { Group, Item } from '@/components/list';
import { EmptyState, GlassInput, Pill, SectionRow } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { eventFields, eventRange, formatDay, formatEventTime, groupByDay } from '@/lib/events';
import { uid, useChat } from '@/store/chat';
import { useSettings } from '@/store/settings';
import type { AgendaEvent } from '@/types/chat';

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

/** Agenda propia (F28-2): eventos cifrados en el teléfono. El asistente la usa si se elige en Ajustes → Apps predeterminadas. */
export default function Events() {
  const events = useChat((s) => s.events);
  const save = useChat((s) => s.saveEvent);
  const remove = useChat((s) => s.removeEvent);
  const agendaApp = useSettings((s) => s.agendaApp);
  const [form, setForm] = useState<Form | null>(null);
  const [problem, setProblem] = useState('');
  const now = new Date();
  const groups = groupByDay(events, now);
  const patch = (p: Partial<Form>) => setForm((f) => (f ? { ...f, ...p } : f));

  const edit = (e: AgendaEvent) => {
    setProblem('');
    setForm({ id: e.id, title: e.title, ...eventFields(e), allDay: !!e.allDay, notes: e.notes ?? '' });
  };

  const commit = () => {
    if (!form) return;
    if (!form.title.trim()) return setProblem('Escribe el título.');
    const range = eventRange(form.day, form.time, form.minutes, form.allDay, new Date());
    if (!range) return setProblem('Revisa el día (dd/mm/aaaa) y la hora (hh:mm), o marca «Todo el día».');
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
    <Screen>
      <BackHeader title="Agenda" subtitle="Tus eventos, sin salir del teléfono" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 56 }} keyboardShouldPersistTaps="handled">
        {form ? (
          <View style={{ gap: 14 }}>
            <GlassInput big value={form.title} onChangeText={(title) => patch({ title })} placeholder="Título del evento" accessibilityLabel="Título del evento" />
            <Glass raised style={{ borderRadius: 24 }}>
              <View style={{ padding: 16, gap: 14 }}>
                <GlassInput label="Día" value={form.day} onChangeText={(day) => patch({ day })} placeholder="dd/mm/aaaa" accessibilityLabel="Día" keyboardType="numbers-and-punctuation" />
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <T weight="semibold">Todo el día</T>
                  <Switch isSelected={form.allDay} onSelectedChange={(allDay) => patch({ allDay })} />
                </View>
                {form.allDay ? null : (
                  <View style={{ flexDirection: 'row', gap: 12 }}>
                    <View style={{ flex: 1 }}>
                      <GlassInput label="Hora" value={form.time} onChangeText={(time) => patch({ time })} placeholder="hh:mm" accessibilityLabel="Hora" keyboardType="numbers-and-punctuation" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <GlassInput label="Minutos" value={form.minutes} onChangeText={(minutes) => patch({ minutes })} placeholder="60" accessibilityLabel="Duración en minutos" keyboardType="number-pad" />
                    </View>
                  </View>
                )}
              </View>
            </Glass>
            <GlassInput label="Notas" value={form.notes} onChangeText={(notes) => patch({ notes })} placeholder="Opcional" accessibilityLabel="Notas del evento" multiline minHeight={90} />
            {problem ? <T size={13} style={{ color: '#E5484D' }}>{problem}</T> : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              <Pill primary label="Guardar" icon="check" onPress={commit} />
              <Pill label="Cancelar" onPress={() => setForm(null)} />
              {form.id ? <Pill danger label="Borrar" icon="trash" onPress={askDelete} /> : null}
            </View>
          </View>
        ) : (
          <>
            <Pill primary label="Nuevo evento" icon="plus" onPress={() => { setProblem(''); setForm(blank()); }} />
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
