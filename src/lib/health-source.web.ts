/** Salud es solo del teléfono: en el escritorio no hay export de Gadgetbridge ni la base de datos nativa. */
import type { HealthDay } from './health';

export async function loadHealth(_folder: string, _days = 30): Promise<{ days: HealthDay[]; exported: number }> {
  throw new Error('Solo en Android');
}
