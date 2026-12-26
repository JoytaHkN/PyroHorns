/** Consumo de CPU para Diagnóstico (ver PyroHornsSystemModule.kt). */
import { requireOptionalNativeModule } from 'expo';

const native = requireOptionalNativeModule<{ cpuSample(): Promise<string> }>('PyroHornsSystem');

/** Contadores de CPU de la app, sus hilos y sus procesos aparte (JSON), o null si el módulo no está. */
export const cpuSample = async (): Promise<string | null> => (native ? native.cpuSample() : null);
