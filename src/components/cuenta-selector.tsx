/**
 * Spec 002 (corrección A): con qué cuenta trabaja el agente que se está escogiendo (Cuenta 1 o Cuenta 2), con su estado. Vale para el
 * Taller y el chat general. La Cuenta 2 solo se ofrece si tiene sesión (o ya está elegida); si no, «＋ Cuenta 2» lleva a iniciarla.
 */
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { cuentaChip, cuentaDe, cuentasVisibles, DUAL_NAME, type DualService, type Slot } from '@/lib/cuentas-dobles';
import { cambiarCuentaAgente, refreshCuentas, useCuentasEstado } from '@/store/cuentas-estado';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';
import { Chips } from './chips';
import { T } from './text';

export function CuentaSelector({ service, onLeave }: { service: DualService; onLeave?: () => void }) {
  const pal = usePalette();
  const elegida = useSettings((s) => cuentaDe(s.cuentaAgente, service));
  const state = useCuentasEstado((s) => s.status?.[service]);
  const looking = useCuentasEstado((s) => s.looking);
  useEffect(() => void refreshCuentas().catch(() => {}), []);
  const visibles = cuentasVisibles(state, elegida);
  const sinSesion = state?.[elegida] === 'no' && service !== 'opencode';
  return (
    <View style={{ gap: 6 }}>
      <T size={12} weight="semibold">{`${DUAL_NAME[service]} · cuenta`}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        <Chips values={visibles.map((id) => ({ id, label: cuentaChip(service, id, state?.[id]) }))} value={elegida} onPick={(slot: Slot) => cambiarCuentaAgente(service, slot)} />
        {visibles.length === 1 ? (
          <Pressable hitSlop={8} onPress={() => (onLeave?.(), router.push('/inicio-sesion'))} accessibilityRole="button" accessibilityLabel={`Iniciar la Cuenta 2 de ${DUAL_NAME[service]}`} style={{ borderRadius: 999, borderWidth: 1, borderStyle: 'dashed', borderColor: pal.line, paddingHorizontal: 12, paddingVertical: 6 }}>
            <T size={13} tone="muted">＋ Cuenta 2</T>
          </Pressable>
        ) : null}
      </View>
      {sinSesion ? (
        <T size={11} tone="muted">{`La ${elegida === 'app' ? 'Cuenta 1' : 'Cuenta 2'} de ${DUAL_NAME[service]} no tiene sesión: entra en Perfil → Inicio de sesión.`}</T>
      ) : looking && !state ? (
        <T size={11} tone="muted">Mirando tus cuentas…</T>
      ) : null}
    </View>
  );
}
