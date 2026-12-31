/**
 * Transporte del panel Proxmox (P066): usa el Debian de la app (`linuxRun`) para llegar al `https://IP:8006` con certificado
 * autofirmado. El secreto se guarda SOLO en `expo-secure-store` (S5) y jamás se pasa a `diag` ni se guarda en AsyncStorage (S9).
 */
import * as SecureStore from 'expo-secure-store';
import { linuxRun } from '@pyrohorns/llama/src/terminal';
import { diag } from './diag-log';
import {
  PVE_ROL,
  explicarErrorPve,
  parseNodos,
  parseSalidaPve,
  parseSnapshots,
  parseVms,
  scriptOperacionPve,
  segundosOperacion,
  type ConexionProxmox,
  type NodoProxmox,
  type OperacionPve,
  type SnapshotProxmox,
  type TipoAccionError,
  type VmProxmox,
} from './proxmox';

export const PVE_SECURE_KEY = 'pyrohorns.proxmox.token';

export type EjecutorLinux = (script: string, share: boolean, segundos: number) => Promise<string>;

const ejecutorPorDefecto: EjecutorLinux = async (script, share, segundos) => String(await linuxRun(script, share, segundos));

export async function guardarTokenProxmox(secreto: string): Promise<void> {
  const limpio = secreto.trim();
  if (!limpio) throw new Error('El secreto del token está vacío.');
  await SecureStore.setItemAsync(PVE_SECURE_KEY, limpio, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
}

export async function leerTokenProxmox(): Promise<string | null> {
  try {
    const v = await SecureStore.getItemAsync(PVE_SECURE_KEY);
    return v && v.trim() ? v.trim() : null;
  } catch {
    return null;
  }
}

export async function borrarTokenProxmox(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(PVE_SECURE_KEY);
  } catch {
    // Si el almacén seguro no responde, no bloqueamos «Olvidar» en la interfaz.
  }
}

export type ResultadoLista =
  | { ok: true; vms: VmProxmox[]; nodos: NodoProxmox[] }
  | { ok: false; mensaje: string; sinToken?: boolean };

export type ResultadoSimple = { ok: true; mensaje: string } | { ok: false; mensaje: string; sinToken?: boolean; necesitaForzar?: boolean };

export type ResultadoSnapshots = { ok: true; snapshots: SnapshotProxmox[] } | { ok: false; mensaje: string };

async function correr(
  conn: ConexionProxmox,
  op: OperacionPve,
  accion: TipoAccionError,
  ejecutor: EjecutorLinux,
): Promise<{ ok: true; datos: unknown } | { ok: false; mensaje: string; sinToken?: boolean; necesitaForzar?: boolean }> {
  const secreto = await leerTokenProxmox();
  if (!secreto) {
    return { ok: false, mensaje: 'Falta el secreto del token en el teléfono. Escríbelo en «Configurar llave» (no hace falta volver a generarlo si lo tienes apuntado).', sinToken: true };
  }
  const script = scriptOperacionPve(conn, secreto, op);
  let salida = '';
  try {
    salida = await ejecutor(script, false, segundosOperacion(op));
  } catch (e) {
    return { ok: false, mensaje: explicarErrorPve(0, e instanceof Error ? e.message : String(e), accion, { usuario: conn.tokenId.split('!')[0] ?? '', rol: PVE_ROL }) };
  }
  const r = parseSalidaPve(salida);
  if (!r.ok) {
    diag('proxmox', op.tipo, { ok: false, status: r.status ?? 0 });
    return {
      ok: false,
      mensaje: explicarErrorPve(r.status, r.error, accion, {
        usuario: conn.tokenId.split('!')[0] ?? '',
        rol: PVE_ROL,
        ...(r.codigo ? { codigo: r.codigo } : {}),
      }),
      necesitaForzar: r.codigo === 'apagado_lento',
    };
  }
  diag('proxmox', op.tipo, { ok: true });
  return { ok: true, datos: r.data };
}

export async function listarVmsProxmox(conn: ConexionProxmox, ejecutor: EjecutorLinux = ejecutorPorDefecto): Promise<ResultadoLista> {
  const r = await correr(conn, { tipo: 'listar' }, 'ver', ejecutor);
  if (!r.ok) return { ok: false, mensaje: r.mensaje, ...(r.sinToken ? { sinToken: true } : {}) };
  const datos = (r.datos && typeof r.datos === 'object' ? r.datos : {}) as { vms?: unknown; nodos?: unknown };
  return { ok: true, vms: parseVms(datos.vms), nodos: parseNodos(datos.nodos) };
}

export async function snapshotsDeVm(
  conn: ConexionProxmox,
  vm: Pick<VmProxmox, 'node' | 'vmid' | 'tipo'>,
  ejecutor: EjecutorLinux = ejecutorPorDefecto,
): Promise<ResultadoSnapshots> {
  const r = await correr(conn, { tipo: 'instantaneas', vm }, 'instantaneas', ejecutor);
  if (!r.ok) return { ok: false, mensaje: r.mensaje };
  return { ok: true, snapshots: parseSnapshots(r.datos) };
}

export async function encenderOApagarVm(
  conn: ConexionProxmox,
  vm: VmProxmox,
  accion: 'start' | 'shutdown' | 'stop',
  ejecutor: EjecutorLinux = ejecutorPorDefecto,
): Promise<ResultadoSimple> {
  const r = await correr(conn, { tipo: 'accion', vm, accion }, accion, ejecutor);
  if (!r.ok) return { ok: false, mensaje: r.mensaje, ...(r.sinToken ? { sinToken: true } : {}) };
  const mensaje =
    accion === 'start'
      ? `«${vm.nombre}» está arrancando.`
      : accion === 'shutdown'
        ? `Se ha enviado el apagado normal a «${vm.nombre}».`
        : `Se ha cortado la corriente de «${vm.nombre}».`;
  return { ok: true, mensaje };
}

export async function crearSnapshotVm(
  conn: ConexionProxmox,
  vm: VmProxmox,
  nombre: string,
  ejecutor: EjecutorLinux = ejecutorPorDefecto,
): Promise<ResultadoSimple> {
  const r = await correr(conn, { tipo: 'snapshot', vm, nombre, descripcion: 'Instantánea desde PyroHorns' }, 'snapshot', ejecutor);
  if (!r.ok) return { ok: false, mensaje: r.mensaje, ...(r.sinToken ? { sinToken: true } : {}) };
  return { ok: true, mensaje: `Instantánea «${nombre}» creada en «${vm.nombre}».` };
}

export async function revertirVm(
  conn: ConexionProxmox,
  vm: VmProxmox,
  nombre: string,
  opciones: { arrancarDespues?: boolean; forzarApagado?: boolean } = {},
  ejecutor: EjecutorLinux = ejecutorPorDefecto,
): Promise<ResultadoSimple> {
  const arrancarDespues = opciones.arrancarDespues ?? true;
  const op: OperacionPve = {
    tipo: 'rollback',
    vm,
    nombre,
    arrancarDespues,
    ...(opciones.forzarApagado ? { forzarApagado: true } : {}),
  };
  const r = await correr(conn, op, 'rollback', ejecutor);
  if (!r.ok) {
    return {
      ok: false,
      mensaje: r.mensaje,
      ...(r.sinToken ? { sinToken: true } : {}),
      ...(r.necesitaForzar ? { necesitaForzar: true } : {}),
    };
  }
  return {
    ok: true,
    mensaje: `«${vm.nombre}» volvió a «${nombre}»${arrancarDespues ? ' y está arrancando limpia' : ' (queda apagada)'}.`,
  };
}
