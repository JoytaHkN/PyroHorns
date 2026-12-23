import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Cola } from '@/components/transmitir/cola';
import { Historial } from '@/components/transmitir/historial';
import { Escanear } from '@/components/transmitir/escanear';
import { Navegador } from '@/components/transmitir/navegador';
import { Tabs } from '@/components/finanzas/ui';
import { BackHeader, Screen } from '@/components/screen';

type Tab = 'cola' | 'navegador' | 'escanear' | 'historial';

/** Ver en la tele (como PlayBridge): una cola de videos, audios, fotos y enlaces; un navegador que detecta videos; y el historial. */
export default function Transmitir() {
  const [tab, setTab] = useState<Tab>('cola');
  return (
    <Screen>
      <BackHeader title="Transmitir" subtitle="Tu teléfono en la tele, sin servicios de Google" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Tabs scroll items={[{ id: 'cola', label: 'Cola' }, { id: 'navegador', label: 'Navegador' }, { id: 'escanear', label: 'Escanear' }, { id: 'historial', label: 'Historial' }]} value={tab} onChange={setTab} />
        {/* El navegador sigue montado (oculto) al cambiar de pestaña para no perder la página. */}
        {tab === 'cola' ? <Cola /> : null}
        <View style={tab === 'navegador' ? undefined : { display: 'none' }}><Navegador /></View>
        {tab === 'escanear' ? <Escanear /> : null}
        {tab === 'historial' ? <Historial /> : null}
      </ScrollView>
    </Screen>
  );
}
