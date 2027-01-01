import {
  calendarCreateLocal, calendarEvents, calendarList, calendarReminder, calendarRemove, calendarSave, isCalendarApp, pinCalendarShortcut,
  requestCalendarPermission, setCalendarApp,
} from '@pyrohorns/llama';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Switch } from 'heroui-native';
import { DiaRapido, HoraRapida } from '@/components/dia-hora';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { PermissionsAndroid, Platform, Pressable, View, ScrollView } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Glass } from '@/components/glass';
import { Collapsible, Group, Item, SectionLabel } from '@/components/list';
import { Chip, GlassInput, Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { REMINDERS, REPEATS, byDay, dayKey, localRange, monthGrid, parseOrder, toUtcDay, type CalEvent, type DeviceCalendar, accountsOf, defaultCalendar, ofAccount, OWN_ACCOUNT } from '@/lib/calendar';
import { eventFields, eventRange, formatDay } from '@/lib/events';
import { errorSummary } from '@/lib/log';
import { useChat } from '@/store/chat';
import { useSettings } from '@/store/settings';
import { usePalette, useTheme } from '@/theme/use-palette';
import { Alert } from '@/components/dialog';

interface Form {
  id?: string;
  instanceStart?: number;
  series: boolean;
  calendarId: string;
  title: string;
  day: string;
  time: string;
  minutes: string;
  allDay: boolean;
  location: string;
  notes: string;
  repeat: string;
  reminder: number;
}

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const clock = (ms: number) => new Date(ms).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });

/** El calendario: el mes, los eventos del día y crear, cambiar o borrar en los calendarios que el teléfono sincroniza. */
export default function Calendario() {
  const pal = usePalette();
  const ring = useTheme().colors[1];
  const { orden, t } = useLocalSearchParams<{ orden?: string; t?: string }>();
  const own = useChat((s) => s.events);
  const [granted, setGranted] = useState<boolean | null>(null);
  const [selected, setSelected] = useState(() => new Date());
  const [calendars, setCalendars] = useState<DeviceCalendar[]>([]);
  const [events, setEvents] = useState<CalEvent[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [problem, setProblem] = useState('');
  const [comoApp, setComoApp] = useState(false);
  const [asApp, setAsApp] = useState(() => isCalendarApp());
  const year = selected.getFullYear();
  const month = selected.getMonth();
  const grid = useMemo(() => monthGrid(year, month), [year, month]);
  const writable = calendars.filter((c) => c.writable);
  const stored = useSettings((s) => s.calendarAccount);
  const accounts = useMemo(() => accountsOf(calendars, own.length > 0), [calendars, own.length]);
  // Si la cuenta elegida ya no está en el teléfono, se ven todas.
  const account = accounts.some((a) => a.id === stored) ? stored : null;
  const hidden = !!account && account !== OWN_ACCOUNT && !calendars.some((c) => c.account === account && c.visible);
  const fail = (e: unknown) => Alert.alert('No se pudo', e instanceof Error ? e.message : errorSummary(e));

  const load = useCallback(async () => {
    try {
      const list = (await calendarList()) as DeviceCalendar[];
      setCalendars(list);
      setEvents((await calendarEvents(grid[0]!.getTime(), grid[41]!.getTime() + 86_400_000)) as CalEvent[]);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : errorSummary(e));
    }
  }, [grid]);

  useEffect(() => {
    void requestCalendarPermission().then(setGranted, () => setGranted(false));
  }, []);
  // Al volver (de la app de una cuenta, de otro calendario) se releen los eventos.
  useFocusEffect(useCallback(() => {
    if (granted) void load();
  }, [granted, load]));

  // Los de la agenda propia de PyroHorns (importados, suscritos o creados antes) también se ven.
  const all = useMemo<CalEvent[]>(
    () => [
      ...events,
      ...own.map((e) => ({ id: `propio:${e.id}`, title: e.title, start: e.allDay ? toUtcDay(e.start) : e.start, end: e.allDay ? toUtcDay(e.end) : e.end, allDay: !!e.allDay, location: '', notes: e.notes ?? '', calendarId: '', color: ring, repeats: false })),
    ],
    [events, own, ring],
  );
  const days = useMemo(() => byDay(ofAccount(all, calendars, account), grid), [all, calendars, account, grid]);

  const blank = (date: Date): Form => ({
    series: false,
    calendarId: defaultCalendar(calendars, account)?.id ?? '',
    title: '',
    ...eventFields({ id: '', title: '', start: date.getTime(), end: date.getTime() + 3_600_000, allDay: true, createdAt: 0 }),
    time: '09:00',
    allDay: false,
    location: '',
    notes: '',
    repeat: '',
    reminder: 10,
  });

  // Órdenes de fuera: abrir un día o crear un evento que pide otra app (se revisa y se guarda a mano).
  useEffect(() => {
    const order = parseOrder(orden);
    if (!order || granted !== true) return;
    const start = order.start && order.start > 0 ? order.start : Date.now();
    const date = new Date(start);
    setSelected(date);
    if (order.open !== 'new') return setForm(null);
    const end = order.end && order.end > start ? order.end : start + 3_600_000;
    const fields = eventFields({ id: '', title: '', start, end, allDay: !!order.allDay, createdAt: 0 });
    void calendarList().then((list) => {
      setForm({ ...blank(date), ...fields, calendarId: (defaultCalendar(list as DeviceCalendar[], account) ?? defaultCalendar(list as DeviceCalendar[], null))?.id ?? '', title: order.title ?? '', location: order.location ?? '', notes: order.notes ?? '', allDay: !!order.allDay });
    }, fail);
  }, [orden, t, granted]); // eslint-disable-line react-hooks/exhaustive-deps

  const edit = async (e: CalEvent) => {
    if (e.id.startsWith('propio:')) return router.push('/events');
    try {
      const range = localRange(e);
      const reminder = await calendarReminder(e.id);
      setProblem('');
      setForm({
        id: e.id,
        instanceStart: e.start,
        series: e.repeats,
        calendarId: e.calendarId,
        title: e.title,
        ...eventFields({ id: '', title: '', start: range.start, end: range.end, allDay: e.allDay, createdAt: 0 }),
        allDay: e.allDay,
        location: e.location,
        notes: e.notes,
        repeat: 'keep',
        reminder,
      });
    } catch (err) {
      fail(err);
    }
  };

  // El aviso sale en ventana: con el formulario largo, el texto de abajo empujaba «Guardar» y «Cancelar» fuera de la pantalla.
  const invalid = (text: string) => {
    setProblem(text);
    Alert.alert('Revisa el evento', text);
  };
  const commit = async (force = false) => {
    if (!form) return;
    if (!form.title.trim()) return invalid('Escribe el título.');
    if (!form.calendarId) return invalid(account ? 'Esa cuenta no tiene un calendario donde escribir: elige otro en «Guardar en».' : 'No hay un calendario donde guardar: créalo abajo.');
    const range = eventRange(form.day, form.time, form.minutes, form.allDay, new Date());
    if (!range) return invalid('Revisa el día (dd/mm/aaaa) y la hora (hh:mm), o marca «Todo el día».');
    if (!force && range.start < Date.now() - 60_000) {
      return Alert.alert('Ese momento ya pasó', 'La fecha y la hora ya pasaron. Revísalas si no era a propósito.', [
        { text: 'Revisar', style: 'cancel' },
        { text: 'Guardar igual', onPress: () => { void commit(true); } },
      ]);
    }
    try {
      await calendarSave({
        ...(form.id ? { id: form.id, instanceStart: form.instanceStart } : { calendarId: form.calendarId }),
        title: form.title.trim(),
        start: form.allDay ? toUtcDay(range.start) : range.start,
        end: form.allDay ? toUtcDay(range.end) : range.end,
        allDay: form.allDay,
        location: form.location.trim(),
        notes: form.notes.trim(),
        repeat: form.repeat,
        reminder: form.reminder,
      });
      setForm(null);
      setProblem('');
      setSelected(new Date(range.start));
      await load();
    } catch (err) {
      fail(err);
    }
  };

  const remove = () => {
    if (!form?.id) return;
    const { id, instanceStart, series } = form;
    const run = (only: number) => () =>
      void calendarRemove(id, only).then(() => {
        setForm(null);
        return load();
      }, fail);
    Alert.alert('¿Borrar el evento?', series ? 'Es un evento que se repite.' : 'No se puede deshacer. Si el calendario es de una cuenta, se borra también allí.', [
      { text: 'Cancelar', style: 'cancel' },
      ...(series ? [{ text: 'Solo este', onPress: run(instanceStart!) }] : []),
      { text: series ? 'Toda la serie' : 'Borrar', style: 'destructive' as const, onPress: run(0) },
    ]);
  };

  const toggleApp = async (on: boolean) => {
    try {
      if (on && Platform.OS === 'android' && Number(Platform.Version) >= 33) await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS!);
      await setCalendarApp(on);
      setAsApp(on);
    } catch (e) {
      fail(e);
    }
  };
  const shortcut = () =>
    void pinCalendarShortcut().then((ok) => {
      if (!ok) Alert.alert('Acceso directo', 'Tu pantalla de inicio no permite que las apps lo añadan. Activa el interruptor y usa el icono «Agenda».');
    }, fail);
  const patch = (p: Partial<Form>) => setForm((f) => (f ? { ...f, ...p } : f));
  const today = dayKey(new Date());
  const chosen = dayKey(selected);
  const list = days.get(chosen) ?? [];
  // Lo de la semana que viene (según la cuenta elegida), para no ir día por día.
  const upcoming = Array.from({ length: 7 }, (_, i) => new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() + i + 1))
    .flatMap((date) => (days.get(dayKey(date)) ?? []).map((event) => ({ date, event })))
    .filter((x, i, all) => all.findIndex((y) => y.event.id === x.event.id && y.event.start === x.event.start) === i)
    .slice(0, 6);
  const move = (step: number) => setSelected(new Date(year, month + step, 1));

  return (
    <Screen>
      <BackHeader title="Agenda" subtitle="Los calendarios del teléfono, en un solo lugar" />
      <KeyboardAwareScrollView bottomOffset={80} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 12, gap: 10 }}>
        {granted === false ? (
          <Pressable onPress={() => void requestCalendarPermission().then(setGranted, () => setGranted(false))} accessibilityRole="button" accessibilityLabel="Activar el permiso de calendario">
            <Glass style={{ borderRadius: 18, padding: 14, gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#EF4444' }} />
                <T size={13} weight="semibold" style={{ flex: 1 }}>Sin permiso de calendario</T>
                <T size={13} weight="bold">Activar ›</T>
              </View>
              <T size={12} tone="muted">Si no te lo pide: Ajustes del teléfono → Apps → PyroHorns → Permisos.</T>
            </Glass>
          </Pressable>
        ) : null}
        {form ? (
          <View style={{ gap: 12 }}>
            <GlassInput big value={form.title} onChangeText={(title) => patch({ title })} placeholder="Título del evento" accessibilityLabel="Título del evento" />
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
            <GlassInput label="Lugar" value={form.location} onChangeText={(location) => patch({ location })} placeholder="Opcional" accessibilityLabel="Lugar" />
            <GlassInput label="Notas" value={form.notes} onChangeText={(notes) => patch({ notes })} placeholder="Opcional" accessibilityLabel="Notas del evento" multiline minHeight={80} />
            <SectionLabel>Se repite</SectionLabel>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {form.id ? <Chip label={`${form.repeat === 'keep' ? '✓ ' : ''}Como está`} soft={form.repeat !== 'keep'} onPress={() => patch({ repeat: 'keep' })} /> : null}
              {REPEATS.map((r) => (
                <Chip key={r.id} label={`${form.repeat === r.id ? '✓ ' : ''}${r.label}`} soft={form.repeat !== r.id} onPress={() => patch({ repeat: r.id })} />
              ))}
            </View>
            <SectionLabel>Aviso</SectionLabel>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {REMINDERS.map((r) => (
                <Chip key={r.minutes} label={`${form.reminder === r.minutes ? '✓ ' : ''}${r.label}`} soft={form.reminder !== r.minutes} onPress={() => patch({ reminder: r.minutes })} />
              ))}
            </View>
            {form.id ? (
              <T size={12} tone="muted">{`Calendario: ${calendars.find((c) => c.id === form.calendarId)?.name ?? '—'}${form.series ? ' · los cambios valen para toda la serie' : ''}`}</T>
            ) : (
              <>
                <SectionLabel>Guardar en</SectionLabel>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {writable.map((c) => (
                    <Chip key={c.id} label={`${form.calendarId === c.id ? '✓ ' : ''}${c.name}${c.account && c.account !== c.name ? ` · ${c.account}` : ''}`} soft={form.calendarId !== c.id} onPress={() => patch({ calendarId: c.id })} />
                  ))}
                </View>
              </>
            )}
            {problem ? <T size={13} tone="error">{problem}</T> : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              <Pill primary label="Guardar" icon="check" onPress={() => void commit()} />
              <Pill label="Cancelar" onPress={() => { setForm(null); setProblem(''); }} />
              {form.id ? <Pill danger label="Borrar" icon="trash" onPress={remove} /> : null}
            </View>
          </View>
        ) : (
          <>
            {accounts.length > 1 ? (
              // Una sola fila que se desliza: con varias cuentas ya no empuja el calendario hacia abajo.
              <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                <Chip label={`${account ? '' : '✓ '}Todas`} soft={!!account} onPress={() => useSettings.getState().setCalendarAccount(null)} />
                {accounts.map((a) => (
                  <Chip key={a.id} label={`${account === a.id ? '✓ ' : ''}${a.label}`} soft={account !== a.id} onPress={() => useSettings.getState().setCalendarAccount(a.id)} />
                ))}
              </ScrollView>
            ) : null}
            {hidden ? <T size={12} tone="muted">Los calendarios de esta cuenta están ocultos o sin sincronizar en el teléfono.</T> : null}
            {/* P097: el día manda: qué hay (hoy o el día que elijas), lo próximo y «Nuevo evento»; el mes queda debajo. */}
            <Glass raised style={{ borderRadius: 26, padding: 18, gap: 8 }}>
              <T size={11} weight="bold" tone="muted" style={{ letterSpacing: 1.4 }}>{formatDay(selected.getTime(), new Date()).toUpperCase()}</T>
              {list.length ? (
                list.slice(0, 4).map((e) => {
                  const range = localRange(e);
                  return (
                    <Pressable key={`${e.id}-${e.start}`} onPress={() => void edit(e)} accessibilityRole="button" accessibilityLabel={e.title || 'Sin título'} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <View style={{ width: 5, height: 34, borderRadius: 3, backgroundColor: e.color }} />
                      <View style={{ flex: 1 }}>
                        <T weight="semibold" size={15} numberOfLines={1} maxScale={1.3}>{e.title || 'Sin título'}</T>
                        <T size={12} tone="muted" numberOfLines={1} maxScale={1.3}>{[e.allDay ? 'Todo el día' : `${clock(range.start)} – ${clock(range.end)}`, e.location].filter(Boolean).join(' · ')}</T>
                      </View>
                    </Pressable>
                  );
                })
              ) : (
                <T size={18} weight="bold" maxScale={1.3}>Nada este día</T>
              )}
              {list.length > 4 ? <T size={12} tone="muted">{`y ${list.length - 4} más`}</T> : null}
              {chosen === today && upcoming[0] ? <T size={12} tone="muted" maxScale={1.3}>{`Lo próximo: ${upcoming[0].event.title || 'Sin título'} · ${formatDay(upcoming[0].date.getTime(), new Date())}`}</T> : null}
              {problem ? <T size={13} tone="muted">{problem}</T> : null}
              {granted && !writable.length ? (
                <View style={{ alignSelf: 'flex-start' }}>
                  <Pill small label="Crear un calendario en este teléfono" icon="plus" onPress={() => void calendarCreateLocal('PyroHorns').then(load, fail)} />
                </View>
              ) : (
                <View style={{ alignSelf: 'flex-end', marginTop: 4 }}>
                  <Pill primary small label="Nuevo evento" icon="plus" onPress={() => { setProblem(''); setForm(blank(selected)); }} />
                </View>
              )}
            </Glass>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Pill small label="‹" onPress={() => move(-1)} />
              <T weight="bold" size={18} style={{ flex: 1, textAlign: 'center' }}>{`${MONTHS[month]} ${year}`}</T>
              <Pill small label="›" onPress={() => move(1)} />
              <Pill small label="Hoy" onPress={() => setSelected(new Date())} />
            </View>
            <Glass style={{ borderRadius: 18, padding: 6 }}>
              <View style={{ flexDirection: 'row' }}>
                {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => (
                  <T key={i} size={11} tone="muted" style={{ flex: 1, textAlign: 'center' }}>{d}</T>
                ))}
              </View>
              {[0, 1, 2, 3, 4, 5].map((week) => (
                <View key={week} style={{ flexDirection: 'row' }}>
                  {grid.slice(week * 7, week * 7 + 7).map((date) => {
                    const key = dayKey(date);
                    const marks = days.get(key) ?? [];
                    return (
                      <Pressable
                        key={key}
                        onPress={() => setSelected(date)}
                        accessibilityRole="button"
                        accessibilityLabel={`${date.getDate()} de ${MONTHS[date.getMonth()]}${marks.length ? `, ${marks.length} eventos` : ''}`}
                        style={{ flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: 12, gap: 2, backgroundColor: key === chosen ? pal.surface2 : 'transparent', borderWidth: 1, borderColor: key === today ? ring : 'transparent' }}
                      >
                        <T size={14} weight={key === today ? 'bold' : 'regular'} tone={date.getMonth() === month ? undefined : 'muted'}>{String(date.getDate())}</T>
                        <View style={{ flexDirection: 'row', gap: 2, height: 5 }}>
                          {marks.slice(0, 3).map((e, i) => (
                            <View key={i} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: e.color }} />
                          ))}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </Glass>
            {chosen === today && upcoming.length ? (
              <>
                <SectionLabel>Próximos días</SectionLabel>
                <Group>
                  {upcoming.map(({ date, event }, i) => (
                    <Item
                      key={`${event.id}-${event.start}`}
                      first={i === 0}
                      icon="calendar"
                      tile={
                        <View style={{ width: 40, alignItems: 'center' }}>
                          <T size={17} weight="bold" style={{ color: event.color }}>{String(date.getDate())}</T>
                          <T size={10} tone="muted">{MONTHS[date.getMonth()]!.slice(0, 3)}</T>
                        </View>
                      }
                      title={event.title || 'Sin título'}
                      subtitle={event.allDay ? 'Todo el día' : clock(localRange(event).start)}
                      onPress={() => void edit(event)}
                    />
                  ))}
                </Group>
              </>
            ) : null}
            <Collapsible title="Usarlo como tu calendario" detail={asApp ? 'PyroHorns es tu calendario' : 'Icono «Agenda», eventos de otras apps y avisos'} open={comoApp} onToggle={() => setComoApp((v) => !v)}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <T weight="semibold">PyroHorns es mi calendario</T>
                  <T size={12} tone="muted">Pone el icono «Agenda», abre lo que otras apps manden al calendario y avisa de tus eventos.</T>
                </View>
                <Switch isSelected={asApp} onSelectedChange={(on) => void toggleApp(on)} />
              </View>
              <Pill small label="Poner acceso directo en el inicio" onPress={shortcut} />
              <T size={12} tone="muted">Antes de desinstalar otros calendarios: la sincronización de Google u Outlook la hace su propia app. Si la quitas, esos eventos dejan de actualizarse. Prueba unos días con todo instalado (verás avisos repetidos) y revisa que sigan llegando.</T>
                        </Collapsible>
            <Group>
              <Item first icon="share" title="Importar, exportar y suscripciones (.ics)" subtitle="En Eventos de PyroHorns: archivos y enlaces de otros calendarios" onPress={() => router.push('/events')} />
            </Group>
          </>
        )}
      </KeyboardAwareScrollView>
    </Screen>
  );
}
