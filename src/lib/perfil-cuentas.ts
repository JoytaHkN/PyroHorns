/** P097: los chips de cuentas de la tarjeta de Perfil (lo que se ve sin abrir «Inicio de sesión»). Puro. */
import { DUAL_NAME, DUAL_SERVICES, type DualService, type DualStatus } from './cuentas-dobles';

/** ok: alguna de sus cuentas tiene sesión; falta: el agente ni está instalado; no: instalado pero sin sesión. */
export type EstadoChip = 'ok' | 'no' | 'falta';
export interface ChipCuenta {
  id: DualService;
  nombre: string;
  estado: EstadoChip;
}

export function chipsDeCuentas(status: DualStatus | null): ChipCuenta[] {
  return DUAL_SERVICES.map((id) => {
    const s = status?.[id];
    const estado: EstadoChip = !s ? 'falta' : s.app === 'ok' || s.terminal === 'ok' ? 'ok' : s.app === 'falta' && s.terminal === 'falta' ? 'falta' : 'no';
    return { id, nombre: DUAL_NAME[id], estado };
  });
}
