/** Patrimonio (pestañas Activos y Pasivos de Tally): tus cuentas con saldo, otros activos, lo que te deben, lo que debes y el total. */
import { useState } from 'react';
import { View } from 'react-native';
import { Alert } from '@/components/dialog';
import { VasoMeta } from '@/components/meta-viva';
import { Glass } from '@/components/glass';
import { Tile3D } from '@/components/icons';
import { Group, Item, SectionLabel } from '@/components/list';
import { Chip, Pill } from '@/components/premium';
import { T } from '@/components/text';
import { useUndo } from '@/components/use-undo';
import { accounts, assets, balance, cardsLabel, emojiOfAccount, loans, netWorth, nextDue, remaining, type Account } from '@/lib/cuentas';
import { pesos } from '@/lib/finanzas';
import { useChat } from '@/store/chat';
import type { Go } from './tipos';
import { Dot, Money, Tabs, colorOf } from './ui';

/** Lo que se lee bajo el nombre de la cuenta: en una tarjeta de crédito, que su número es el cupo disponible; y los dígitos que tiene registrados. */
const accountNote = (a: Account): string | undefined =>
  [a.kind === 'credito' ? `Cupo disponible${a.limit ? ` de ${pesos(a.limit)}` : ''}` : '', cardsLabel(a)].filter(Boolean).join(' · ') || undefined;

const dayShort = (at: number) => new Date(at).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' });

export function Patrimonio({ go }: { go: Go }) {
  const records = useChat((s) => s.money);
  const undo = useUndo();
  const [tab, setTab] = useState<'activos' | 'pasivos'>('activos');
  const worth = netWorth(records);
  const all = accounts(records, true);
  const live = all.filter((a) => !a.archived);
  const archived = all.filter((a) => a.archived);
  const cash = live.filter((a) => a.kind !== 'credito');
  const cards = live.filter((a) => a.kind === 'credito');
  const open = loans(records).filter((l) => !l.closed);
  const lent = open.filter((l) => l.direction === 'me-deben');
  const borrowed = open.filter((l) => l.direction === 'debo');
  const closed = loans(records).filter((l) => l.closed);

  const accountMenu = (id: string) => {
    const a = all.find((x) => x.id === id);
    if (!a) return;
    Alert.alert(a.name, `Saldo ${pesos(balance(id, records))}`, [
      { text: 'Ajustar saldo', onPress: () => go({ t: 'ajuste', account: id }) },
      { text: 'Editar', onPress: () => go({ t: 'cuenta', initial: a }) },
      { text: a.archived ? 'Desarchivar' : 'Archivar', onPress: () => useChat.getState().saveMoney({ ...a, archived: a.archived ? undefined : true } as typeof a) },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: () => {
          Alert.alert('¿Borrar esta cuenta?', `Se borra «${a.name}» y sus transferencias y ajustes. Los movimientos se quedan sin cuenta (nada se pierde). Puedes deshacer.`, [
            { text: 'Cancelar', style: 'cancel' },
            {
              text: 'Borrar',
              style: 'destructive',
              onPress: () => {
                const used = records.filter((r) => (r.type === 'mov' && r.accountId === id) || (r.type === 'transfer' && (r.from === id || r.to === id)) || (r.type === 'ajuste' && r.account === id));
                useChat.getState().removeMoney(id);
                for (const r of used) if (r.type === 'mov') useChat.getState().saveMoney({ ...r, accountId: undefined } as typeof r);
                for (const r of used) if (r.type === 'transfer' || r.type === 'ajuste') useChat.getState().removeMoney(r.id);
                undo('Cuenta borrada', () => {
                  useChat.getState().saveMoney(a);
                  used.forEach((r) => useChat.getState().saveMoney(r));
                });
              },
            },
          ]);
        },
      },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  };

  const accountRow = (a: (typeof all)[number], first: boolean) => (
    <Item key={a.id} first={first} icon="note" tile={<Tile3D emoji={emojiOfAccount(a)} size={36} />} title={a.name} subtitle={a.archived ? 'Archivada' : accountNote(a)} end={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{a.kind === 'credito' && a.limit && a.limit > 0 ? <VasoMeta ancho={26} alto={36} percent={(100 * balance(a.id, records)) / a.limit} error={balance(a.id, records) / a.limit < 0.1} etiqueta={`Cupo disponible de ${a.name}`} /> : null}<Dot color={colorOf(all.indexOf(a))} /><Money value={balance(a.id, records)} weight="semibold" size={14} /></View>} onPress={() => accountMenu(a.id)} />
  );
  const loanRow = (l: (typeof lent)[number], first: boolean) => {
    const due = nextDue(l);
    return <Item key={l.id} first={first} icon="note" tile={<Tile3D emoji="🤝" size={36} />} title={l.person} subtitle={l.closed ? (l.closed === 'pagado' ? 'Pagado' : 'Perdonado') : due ? `Vence ${dayShort(due)}` : 'Sin fecha de pago'} end={<Money value={remaining(l)} weight="semibold" size={14} />} onPress={() => go({ t: 'prestamo-ver', id: l.id })} />;
  };

  return (
    <View style={{ gap: 10 }}>
      <Glass raised fire style={{ borderRadius: 26, padding: 18, gap: 6 }}>
        <T size={12} tone="muted">Patrimonio</T>
        <Money value={worth.total} size={32} weight="bold" />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T size={12} tone="muted">{`Tienes ${pesos(worth.accounts + worth.assets + worth.owedToMe)}`}</T>
          <T size={12} tone="muted">{`Debes ${pesos(worth.iOwe)}`}</T>
        </View>
      </Glass>
      <Tabs items={[{ id: 'activos', label: 'Activos' }, { id: 'pasivos', label: 'Pasivos' }]} value={tab} onChange={setTab} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Pill primary label="Nueva cuenta" icon="plus" onPress={() => go({ t: 'cuenta' })} />
        <Pill label="Nuevo préstamo" onPress={() => go({ t: 'prestamo' })} />
        <Pill label="Otro activo" onPress={() => go({ t: 'activo' })} />
      </View>

      {tab === 'activos' ? (
        <>
          <SectionLabel>Cuentas</SectionLabel>
          {cash.length ? <Group>{cash.map((a, i) => accountRow(a, i === 0))}</Group> : <T size={13} tone="muted">Crea tus cuentas (banco, billetera, efectivo…) con lo que tienen hoy.</T>}
          {assets(records).length ? (
            <>
              <SectionLabel>Otros activos</SectionLabel>
              <Group>
                {assets(records).map((a, i) => (
                  <Item key={a.id} first={i === 0} icon="note" tile={<Tile3D emoji={a.emoji} size={36} />} title={a.name} end={<Money value={a.value} weight="semibold" size={14} />} onPress={() => go({ t: 'activo', initial: a })} />
                ))}
              </Group>
            </>
          ) : null}
          {lent.length ? (
            <>
              <SectionLabel>Me deben</SectionLabel>
              <Group>{lent.map((l, i) => loanRow(l, i === 0))}</Group>
            </>
          ) : null}
        </>
      ) : (
        <>
          <SectionLabel>Tarjetas de crédito</SectionLabel>
          <T size={12} tone="muted">El número de cada tarjeta es su cupo disponible: las compras lo bajan y los pagos lo suben.</T>
          {cards.length ? <Group>{cards.map((a, i) => accountRow(a, i === 0))}</Group> : <T size={13} tone="muted">Sin tarjetas. Al crear una cuenta, elige «Tarjeta de crédito».</T>}
          <SectionLabel>Debo</SectionLabel>
          {borrowed.length ? <Group>{borrowed.map((l, i) => loanRow(l, i === 0))}</Group> : <T size={13} tone="muted">No debes nada a nadie.</T>}
        </>
      )}
      {closed.length ? (
        <>
          <SectionLabel>Préstamos cerrados</SectionLabel>
          <Group>{closed.map((l, i) => loanRow(l, i === 0))}</Group>
        </>
      ) : null}
      {archived.length ? (
        <>
          <SectionLabel>Cuentas archivadas</SectionLabel>
          <Group>{archived.map((a, i) => accountRow(a, i === 0))}</Group>
        </>
      ) : null}
      <Chip label="Los saldos no se guardan: se calculan con lo que anotas en cada cuenta." soft />
    </View>
  );
}
