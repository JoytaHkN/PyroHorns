/** Integración del Centro de actividad con keepWorking y otros emisores. */
import type { DoneInfo } from './background';
import { cleanLabel } from './done-notice';
import { useActividad } from '@/store/actividad';

const activos = new Map<string, string>();

const origenDesdeLabel = (label: string): string => {
  if (label.includes('respuesta') || label.includes('chat')) return 'Chat';
  if (label.includes('Taller') || label.includes('turno')) return 'Taller';
  if (label.includes('voz')) return 'Voz';
  if (label.includes('Descargando')) return 'Descargas';
  if (label.includes('Instalando')) return 'Instalación';
  if (label.includes('materia') || label.includes('material') || label.includes('biblioteca')) return 'Cuadernos';
  if (label.includes('Leyendo documento')) return 'Documentos';
  if (label.includes('finanzas')) return 'Finanzas';
  if (label.includes('imagen')) return 'Imágenes';
  if (label.includes('modelo')) return 'Modelos';
  if (label.includes('Linux')) return 'Sistema';
  if (label.includes('rendimiento')) return 'Benchmark';
  return 'Sistema';
};

export function registrarInicio(holdId: number, label: string, route: string): void {
  const titulo = cleanLabel(label) || 'Tarea';
  const id = useActividad.getState().registrar({
    titulo,
    origen: origenDesdeLabel(label),
    ruta: route || undefined,
  });
  activos.set(String(holdId), id);
}

export function registrarFin(holdId: number, label: string, route: string, ms: number, info?: DoneInfo): void {
  const actId = activos.get(String(holdId));
  if (actId) {
    activos.delete(String(holdId));
    useActividad.getState().actualizar(actId, {
      estado: info?.skip ? 'cancelada' : info?.failed ? 'error' : 'completada',
      fin: Date.now(),
      resultado: info?.text || (info?.failed ? 'Error' : `Completada en ${Math.round(ms / 1000)} s`),
      error: info?.failed ? (info.text || 'Error desconocido') : undefined,
    });
  } else {
    const titulo = cleanLabel(label) || 'Tarea';
    useActividad.getState().registrar({
      titulo,
      origen: origenDesdeLabel(label),
      estado: info?.skip ? 'cancelada' : info?.failed ? 'error' : 'completada',
      ruta: route || undefined,
      resultado: info?.text,
      error: info?.failed ? (info.text || 'Error desconocido') : undefined,
    });
    const items = useActividad.getState().items;
    if (items.length > 0) {
      useActividad.getState().actualizar(items[0]!.id, { fin: Date.now() });
    }
  }
}

export function recuperarHuerfanas(): void {
  useActividad.getState().recuperar();
}

export function depurarActividades(): void {
  useActividad.getState().depurar();
}
