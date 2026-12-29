/** Spec 002: elegir con qué cuenta trabaja el agente (la de la app o la de la terminal). Vale para el Taller y el chat general. */
import { View } from 'react-native';
import { cuentaDe, SLOT_LABEL, SLOTS, type DualService } from '@/lib/cuentas-dobles';
import { useSettings } from '@/store/settings';
import { Chips } from './chips';
import { T } from './text';

export function CuentaSelector({ service }: { service: DualService }) {
  const elegida = useSettings((s) => cuentaDe(s.cuentaAgente, service));
  const set = useSettings((s) => s.setCuentaAgente);
  return (
    <View style={{ gap: 6 }}>
      <T weight="semibold">Cuenta</T>
      <Chips values={SLOTS.map((id) => ({ id, label: SLOT_LABEL[id] }))} value={elegida} onPick={(slot) => set(service, slot)} />
      <T size={11} tone="muted">Puedes elegir cualquiera, aunque todavía no tenga sesión; si le falta, entra en Perfil → Inicio de sesión. Por defecto, la de la app.</T>
    </View>
  );
}
