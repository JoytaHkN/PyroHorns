/**
 * Toma las muestras de CPU para Diagnóstico: una por minuto con la app abierta y otra al pasar a segundo plano y al volver.
 * En segundo plano no se despierta nada (los temporizadores de JS se pausan); como los contadores son acumulados, la muestra
 * al volver cuenta todo lo gastado mientras tanto. Se guardan los últimos 60 intervalos, solo en memoria.
 */
import { AppState } from 'react-native';
import { readDeviceStatus } from '@pyrohorns/llama';
import { cpuSample } from '@pyrohorns/llama/src/system';
import { parseDeviceStatus } from './bench';
import { cpuEntry, parseCpu, type CpuEntry, type CpuRaw } from './cpu-monitor';

const EVERY_MS = 60_000;
const KEEP = 60;

let prev: CpuRaw | null = null;
let prevBg = false;
let busy = false;
let started = false;
const entries: CpuEntry[] = [];
const listeners = new Set<() => void>();

/** Toma una muestra y, si hay una anterior, guarda el intervalo entre las dos. */
export async function sampleCpu(): Promise<void> {
  if (busy) return;
  busy = true;
  try {
    const cur = parseCpu(await cpuSample());
    if (!cur) return;
    if (prev) {
      const dev = parseDeviceStatus(readDeviceStatus());
      const entry = cpuEntry(prev, cur, { end: Date.now(), bg: prevBg, thermal: dev?.thermal ?? -1, tempC: dev?.batteryTempC ?? -1 });
      // Menos de un segundo: se alarga el intervalo en curso.
      if (!entry) return;
      entries.push(entry);
      if (entries.length > KEEP) entries.shift();
      listeners.forEach((l) => l());
    }
    prev = cur;
    prevBg = AppState.currentState !== 'active';
  } catch {
    // Sin medida esta vez; la siguiente cubre también este intervalo.
  } finally {
    busy = false;
  }
}

/** Empieza a medir (una vez, al arrancar la app en Android). */
export function startCpuMonitor(): void {
  if (started) return;
  started = true;
  void sampleCpu();
  setInterval(() => void sampleCpu(), EVERY_MS);
  AppState.addEventListener('change', () => void sampleCpu());
}

export const cpuEntries = (): CpuEntry[] => entries.slice();

export function onCpuEntry(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
