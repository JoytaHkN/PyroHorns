export type SensorId = 'movimiento' | 'sonometro' | 'luxometro' | 'magnetometro';

export interface MuestraSensor {
  at: number;
  value: number;
  x?: number;
  y?: number;
  z?: number;
}

export const MAX_MUESTRAS_SENSOR = 300;
export const ACELERACION_GRAVEDAD = 9.80665;

/** Intensidad vectorial en los tres ejes (misma unidad que los componentes). */
export function magnitudVectorial(x: number, y: number, z: number): number {
  return Math.sqrt(x * x + y * y + z * z);
}

/** CSV simple, UTF-8 y con punto decimal, compatible con hojas de cálculo. */
export function csvSensor(muestras: readonly MuestraSensor[], unidad: string): string {
  const rows = ['timestamp_ms,x,y,z,valor,unidad'];
  for (const m of muestras) {
    const n = (v: number | undefined) => (v === undefined || !Number.isFinite(v) ? '' : String(Number(v.toFixed(5))));
    rows.push([String(Math.round(m.at)), n(m.x), n(m.y), n(m.z), n(m.value), unidad].join(','));
  }
  return `${rows.join('\n')}\n`;
}

export function nombreCsvSensor(sensor: SensorId, at: number): string {
  return `pyrohorns-${sensor}-${new Date(at).toISOString().replace(/[:.]/g, '-')}.csv`;
}
