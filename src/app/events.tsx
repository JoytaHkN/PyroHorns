import { router } from 'expo-router';
import { Button, Input, Switch } from 'heroui-native';
import { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { Group, Item, SectionLabel } from '@/components/list';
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
      <BackHeader title="Agenda" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {form ? (
          <View style={{ gap: 10 }}>
            <Input value={form.title} onChangeText={(title) => patch({ title })} placeholder="Título" accessibilityLabel="Título del evento" />
            <Input value={form.day} onChangeText={(day) => patch({ day })} placeholder="Día: dd/mm/aaaa" accessibilityLabel="Día" keyboardType="numbers-and-punctuation" />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Switch isSelected={form.allDay} onSelectedChange={(allDay) => patch({ allDay })} />
              <T size={14}>Todo el día</T>
            </View>
            {form.allDay ? null : (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Input value={form.time} onChangeText={(time) => patch({ time })} placeholder="Hora: hh:mm" accessibilityLabel="Hora" keyboardType="numbers-and-punctuation" />
                </View>
                <View style={{ flex: 1 }}>
                  <Input value={form.minutes} onChangeText={(minutes) => patch({ minutes })} placeholder="Minutos" accessibilityLabel="Duración en minutos" keyboardType="number-pad" />
                </View>
              </View>
            )}
            <Input value={form.notes} onChangeText={(notes) => patch({ notes })} placeholder="Notas (opcional)" accessibilityLabel="Notas del evento" multiline />
            {problem ? <T size={13}>{problem}</T> : null}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button size="sm" onPress={commit}>
                <Button.Label>Guardar</Button.Label>
              </Button>
              <Button size="sm" variant="secondary" onPress={() => setForm(null)}>
                <Button.Label>Cancelar</Button.Label>
              </Button>
              {form.id ? (
                <Button size="sm" variant="danger" onPress={askDelete}>
                  <Button.Label>Borrar</Button.Label>
                </Button>
              ) : null}
            </View>
          </View>
        ) : (
          <>
            <Button onPress={() => { setProblem(''); setForm(blank()); }}>
              <Button.Label>Nuevo evento</Button.Label>
            </Button>
            {groups.length === 0 ? (
              <T size={13} tone="muted">
                Sin eventos próximos. Toca «Nuevo evento» o pídelo en el chat: «agenda dentista mañana a las 10».
              </T>
            ) : (
              groups.map((g) => (
                <View key={g.day} style={{ gap: 4 }}>
                  <SectionLabel>{formatDay(g.day, now)}</SectionLabel>
                  <Group>
                    {g.events.map((e, i) => (
                      <Item key={e.id} first={i === 0} icon="tasks" title={e.title} subtitle={`${formatEventTime(e)}${e.notes ? ` · ${e.notes}` : ''}`} onPress={() => edit(e)} />
                    ))}
                  </Group>
                </View>
              ))
            )}
            <T size={12} tone="muted">
              {agendaApp === 'pyrohorns'
                ? 'El asistente guarda y lee tus eventos aquí.'
                : 'El asistente sigue usando el Calendario del teléfono. Para que use esta agenda: Ajustes → Apps predeterminadas → Agenda.'}
            </T>
            <Button size="sm" variant="ghost" onPress={() => router.push('/defaults')}>
              <Button.Label>Apps predeterminadas</Button.Label>
            </Button>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
