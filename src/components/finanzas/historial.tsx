/** Historial de Finanzas (como el de Tally): todo lo anotado, con búsqueda, filtros, archivar y selección múltiple. */
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Glass } from '@/components/glass';
import { Tile3D } from '@/components/icons';
import { Chip, Pill } from '@/components/premium';
import { T } from '@/components/text';
import { useUndo } from '@/components/use-undo';
import { Alert } from '@/components/dialog';
import { accounts, type Transfer } from '@/lib/cuentas';
import { emojiFor, pesos } from '@/lib/finanzas';
import { filterEntries, groupByMonth, KIND_LABEL, ledger, optionCounts, suggestions, type Entry, type EntryKind, type Filter } from '@/lib/historial';
import { useChat } from '@/store/chat';
import { useFinanzas } from '@/store/finanzas';
import { usePalette } from '@/theme/use-palette';
import type { Go } from './tipos';
import { Dot, Money, TextField, colorOf } from './ui';

const hour = (at: number) => new Date(at).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
const dayName = (at: number) => new Date(at).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' });
const emojiOf = (e: Entry) => (e.kind === 'transfer' ? '↔️' : e.kind === 'ajuste' ? '⚖️' : e.kind === 'prestamo' || e.kind === 'pago' ? '🤝' : emojiFor(e.category));

export function Historial({ go, seed }: { go: Go; seed?: Filter }) {
  const pal = usePalette();
  const records = useChat((s) => s.money);
  const hide = useFinanzas((s) => s.hide);
  const undo = useUndo();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>(seed ?? {});
  const [open, setOpen] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [panel, setPanel] = useState(false);
  const list = accounts(records, true);
  const all = useMemo(() => ledger(records), [records]);
  const f: Filter = { ...filter, query };
  const shown = useMemo(() => filterEntries(all, f, list), [all, filter, query, records]); // eslint-disable-line react-hooks/exhaustive-deps
  const months = useMemo(() => groupByMonth(shown), [shown]);
  const hints = suggestions(all, list, query);
  const archivedCount = useMemo(() => filterEntries(all, { archived: true }, list).length, [all, records]); // eslint-disable-line react-hooks/exhaustive-deps
  const name = (id: string) => list.find((a) => a.id === id)?.name ?? '';
  const colorFor = (id: string) => colorOf(list.findIndex((a) => a.id === id));
  const active = [filter.account && name(filter.account), filter.kind && KIND_LABEL[filter.kind], filter.category, filter.person].filter(Boolean) as string[];

  const recordOf = (e: Entry) => records.find((r) => r.id === e.id);
  const edit = (e: Entry) => {
    const r = recordOf(e);
    if (!r) return;
    if (r.type === 'mov') go({ t: 'mov', initial: r });
    else if (r.type === 'transfer') go({ t: 'transfer', initial: r as Transfer });
    else if (r.type === 'ajuste') go({ t: 'ajuste', account: r.account });
    else if (r.type === 'prestamo') go({ t: 'prestamo-ver', id: r.id });
  };
  const toggle = (key: string) => setPicked((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p, key]));
  const selected = shown.filter((e) => picked.includes(e.key));
  const removable = selected.filter((e) => e.kind !== 'prestamo' && e.kind !== 'pago');

  const archive = (items: Entry[], value: boolean) => {
    for (const e of items) {
      const r = recordOf(e);
      if (r && (r.type === 'mov' || r.type === 'transfer' || r.type === 'ajuste')) useChat.getState().saveMoney({ ...r, archived: value || undefined } as typeof r);
    }
    setPicked([]);
  };
  const remove = (items: Entry[]) => {
    const old = items.map(recordOf).filter((r): r is NonNullable<typeof r> => !!r);
    for (const r of old) useChat.getState().removeMoney(r.id);
    setPicked([]);
    setOpen(null);
    undo(old.length === 1 ? 'Movimiento borrado' : `${old.length} movimientos borrados`, () => old.forEach((r) => useChat.getState().saveMoney(r)));
  };

  const options = (field: 'account' | 'kind' | 'category' | 'person') => optionCounts(all, f, list, field);
  const chooser = (title: string, field: 'account' | 'kind' | 'category' | 'person') => (
    <View style={{ gap: 6 }}>
      <T size={12} tone="muted">{title}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {options(field).map(([key, n]) => {
          const label = field === 'account' ? name(key) : field === 'kind' ? KIND_LABEL[key as EntryKind] : key;
          const on = filter[field] === key;
          return <Chip key={key} label={`${label} · ${n}`} soft={!on} onPress={() => setFilter({ ...filter, [field]: on ? undefined : (key as never) })} />;
        })}
      </View>
    </View>
  );

  return (
    <View style={{ gap: 10 }}>
      <TextField value={query} onChange={setQuery} placeholder="Buscar: una palabra, un monto, un mes…" />
      {hints.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {hints.map((h) => (
            <Chip key={h} label={h} soft onPress={() => setQuery(h)} />
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <Chip label={`Filtros${active.length ? ` (${active.length})` : ''}`} soft={!active.length} onPress={() => setPanel(!panel)} />
        <Chip label={filter.archived ? `Archivados (${archivedCount})` : `Archivados · ${archivedCount}`} soft={!filter.archived} onPress={() => setFilter({ ...filter, archived: !filter.archived })} />
        {active.length || query ? <Chip label="Limpiar" soft onPress={() => (setFilter({}), setQuery(''))} /> : null}
      </View>
      {active.length ? <T size={12} tone="muted">{active.join(' · ')}</T> : null}
      {panel ? (
        <Glass raised style={{ borderRadius: 20, padding: 14, gap: 12 }}>
          {chooser('Cuenta', 'account')}
          {chooser('Tipo', 'kind')}
          {chooser('Categoría', 'category')}
          {chooser('Persona', 'person')}
        </Glass>
      ) : null}

      {picked.length ? (
        <Glass raised style={{ borderRadius: 18, padding: 12, gap: 8 }}>
          <T weight="semibold">{`${picked.length} seleccionados`}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Pill small label={filter.archived ? 'Desarchivar' : 'Archivar'} onPress={() => archive(selected, !!filter.archived === false)} />
            {removable.length ? <Pill small label="Borrar" onPress={() => Alert.alert('¿Borrar?', `${removable.length} movimientos. Podrás deshacerlo unos segundos.`, [{ text: 'Cancelar', style: 'cancel' }, { text: 'Borrar', style: 'destructive', onPress: () => remove(removable) }])} /> : null}
            <Pill small label="Cancelar" onPress={() => setPicked([])} />
          </View>
        </Glass>
      ) : null}

      {months.length ? (
        months.map((m) => (
          <View key={m.key} style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 8 }}>
              <T weight="semibold">{m.label}</T>
              <T size={11} tone="muted">{hide ? 'Recibido •••• · Gastado ••••' : `Recibido ${pesos(m.received)} · Gastado ${pesos(m.spent)}`}</T>
            </View>
            {m.days.map((d) => (
              <View key={d.key} style={{ gap: 4 }}>
                <T size={12} tone="muted" style={{ marginTop: 4 }}>{dayName(d.at)}</T>
                <Glass raised style={{ borderRadius: 20 }}>
                  {d.entries.map((e, i) => {
                    const on = picked.includes(e.key);
                    const expanded = open === e.key;
                    return (
                      <Pressable
                        key={e.key}
                        onPress={() => (picked.length ? toggle(e.key) : setOpen(expanded ? null : e.key))}
                        onLongPress={() => toggle(e.key)}
                        accessibilityRole="button"
                        accessibilityLabel={`${e.title}, ${pesos(e.amount)}`}
                        style={{ padding: 12, gap: 6, backgroundColor: on ? pal.surface2 : 'transparent', borderTopWidth: i ? 1 : 0, borderColor: pal.line }}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                          <Tile3D emoji={emojiOf(e)} size={32} />
                          <View style={{ flex: 1 }}>
                            <T weight="semibold" size={14} numberOfLines={1}>{e.title}</T>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              {e.accountIds.map((id) => (
                                <Dot key={id} color={colorFor(id)} size={8} />
                              ))}
                              <T size={12} tone="muted" numberOfLines={1}>{`${hour(e.at)}${e.place ? ` · ${e.place}` : ''} · ${e.kind === 'gasto' || e.kind === 'ingreso' ? e.category : KIND_LABEL[e.kind]}${e.accountIds.length ? ` · ${e.accountIds.map(name).join(' → ')}` : ''}`}</T>
                            </View>
                          </View>
                          <Money value={e.sign === 0 ? e.amount : e.sign * e.amount} size={14} weight="semibold" />
                        </View>
                        {expanded ? (
                          <View style={{ gap: 6, paddingLeft: 42 }}>
                            {e.detail ? <T size={13}>{e.detail}</T> : null}
                            {e.extra ? <T size={12} tone="muted">{`Incluye un cargo de ${pesos(e.extra)}`}</T> : null}
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                              <Pill small label="Abrir" onPress={() => edit(e)} />
                              {e.kind !== 'prestamo' && e.kind !== 'pago' ? <Pill small label={e.archived ? 'Desarchivar' : 'Archivar'} onPress={() => archive([e], !e.archived)} /> : null}
                              {e.kind !== 'prestamo' && e.kind !== 'pago' ? <Pill small label="Borrar" onPress={() => remove([e])} /> : null}
                            </View>
                          </View>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </Glass>
              </View>
            ))}
          </View>
        ))
      ) : (
        <T size={13} tone="muted">{query || active.length ? 'Nada coincide con eso.' : filter.archived ? 'No hay archivados.' : 'Todavía no hay movimientos. Anota el primero desde Inicio.'}</T>
      )}
    </View>
  );
}

