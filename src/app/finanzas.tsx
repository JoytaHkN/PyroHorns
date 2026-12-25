import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { BackHandler, View, useWindowDimensions } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { AccountForm, AdjustForm, EntryForm, TransferForm } from '@/components/finanzas/formularios';
import { Historial } from '@/components/finanzas/historial';
import { Inicio } from '@/components/finanzas/inicio';
import { Mas } from '@/components/finanzas/mas';
import { Pagos, PagosCard } from '@/components/finanzas/pagos';
import { BillForm, BillView } from '@/components/finanzas/pagos-form';
import { Patrimonio } from '@/components/finanzas/patrimonio';
import { AssetForm, LoanForm, LoanView } from '@/components/finanzas/prestamos';
import { Resumen } from '@/components/finanzas/resumen';
import type { Form } from '@/components/finanzas/tipos';
import { Tabs } from '@/components/finanzas/ui';
import { BackHeader, Screen } from '@/components/screen';
import type { Filter } from '@/lib/historial';
import { syncNotices, syncWidget } from '@/lib/finanzas-avisos';
import { lastText } from '@/lib/finanzas-auto';
import { runAutoBackup } from '@/lib/respaldo-auto';
import { useChat } from '@/store/chat';
import { useFinanzas } from '@/store/finanzas';

type Tab = 'inicio' | 'pagos' | 'historial' | 'resumen' | 'patrimonio' | 'mas';
const TABS: { id: Tab; label: string }[] = [
  { id: 'inicio', label: 'Inicio' },
  { id: 'pagos', label: 'Pagos' },
  { id: 'historial', label: 'Historial' },
  { id: 'resumen', label: 'Resumen' },
  { id: 'patrimonio', label: 'Patrimonio' },
  { id: 'mas', label: 'Más' },
];

/** Finanzas como Tally: cuentas con saldo, un toque por gasto, historial, resumen y patrimonio. Todo cifrado en el teléfono. */
export default function Finanzas() {
  const shared = useLocalSearchParams<{ correo?: string; t?: string; tab?: string; n?: string }>();
  const [tab, setTab] = useState<Tab>('inicio');
  const [form, setForm] = useState<Form | null>(null);
  const [seed, setSeed] = useState<{ filter: Filter; n: number }>({ filter: {}, n: 0 });

  const { width } = useWindowDimensions();
  // En una pantalla ancha (tablet, apaisado) el inicio y el historial van lado a lado, como en Tally.
  const wide = width >= 1180 || (width >= 720 && width < 960);
  const records = useChat((s) => s.money);
  const hide = useFinanzas((s) => s.hide);
  const log = useFinanzas((s) => s.fetchLog);
  useEffect(() => void runAutoBackup(), []);
  // Avisos y widget siguen a lo que anotas (y a «ocultar saldos»).
  useEffect(() => {
    syncNotices();
    syncWidget();
  }, [records, hide]);
  // Un correo compartido desde la app de correo se lee en «Más».
  useEffect(() => {
    if (shared.correo) setTab('mas');
  }, [shared.t, shared.correo]);
  // El aviso de vencimiento de un pago abre «Pagos».
  useEffect(() => {
    if (shared.tab === 'pagos') (setForm(null), setTab('pagos'));
  }, [shared.tab, shared.n]);
  // El gesto «atrás» cierra el formulario antes de salir de Finanzas.
  useEffect(() => {
    if (!form) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => (setForm(null), true));
    return () => sub.remove();
  }, [form]);

  const close = () => setForm(null);
  if (form) {
    if (form.t === 'mov') return <EntryForm key={form.initial.id ?? 'nuevo'} initial={form.initial} onDone={close} />;
    if (form.t === 'transfer') return <TransferForm {...(form.initial ? { initial: form.initial } : {})} onDone={close} />;
    if (form.t === 'ajuste') return <AdjustForm {...(form.account ? { accountId: form.account } : {})} onDone={close} />;
    if (form.t === 'cuenta') return <AccountForm {...(form.initial ? { initial: form.initial } : {})} onDone={close} />;
    if (form.t === 'activo') return <AssetForm {...(form.initial ? { initial: form.initial } : {})} onDone={close} />;
    if (form.t === 'prestamo') return <LoanForm onDone={(id) => setForm(id ? { t: 'prestamo-ver', id } : null)} />;
    if (form.t === 'pago') return <BillForm key={form.initial?.id ?? form.initial?.name ?? 'nuevo'} {...(form.initial ? { initial: form.initial } : {})} onDone={close} />;
    if (form.t === 'pago-ver') return <BillView key={`${form.billId}-${form.period}`} billId={form.billId} period={form.period} go={setForm} onDone={close} />;
    return <LoanView id={form.id} onDone={close} />;
  }

  return (
    <Screen>
      <BackHeader title="Finanzas" subtitle={lastText(log, Date.now()) || 'Cifrado en tu teléfono'} />
      <KeyboardAwareScrollView bottomOffset={80} contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Tabs scroll items={TABS} value={tab} onChange={setTab} />
        <View>
          {tab === 'inicio' && wide ? (
            <View style={{ flexDirection: 'row', gap: 16, alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}><Inicio go={setForm} top={<PagosCard onOpen={() => setTab('pagos')} />} /></View>
              <View style={{ flex: 1 }}><Historial key={seed.n} go={setForm} seed={seed.filter} /></View>
            </View>
          ) : null}
          {tab === 'inicio' && !wide ? <Inicio go={setForm} top={<PagosCard onOpen={() => setTab('pagos')} />} /> : null}
          {tab === 'pagos' ? <Pagos go={setForm} /> : null}
          {tab === 'historial' ? <Historial key={seed.n} go={setForm} seed={seed.filter} /> : null}
          {tab === 'resumen' ? <Resumen onShowHistory={(category) => (setSeed({ filter: { category }, n: seed.n + 1 }), setTab('historial'))} /> : null}
          {tab === 'patrimonio' ? <Patrimonio go={setForm} /> : null}
          {tab === 'mas' ? <Mas go={setForm} mail={shared.correo} /> : null}
        </View>
      </KeyboardAwareScrollView>
    </Screen>
  );
}
