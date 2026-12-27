/** Consumo de CPU para Diagnóstico y, desde P108, el registro de trabajo y el cierre automático (ver PyroHornsSystemModule.kt). */
import { requireOptionalNativeModule } from 'expo';

const native = requireOptionalNativeModule<{
  cpuSample(): Promise<string>;
  workHold?(key: string, label: string, route: string, awake: boolean, maxMs: number): void;
  workRelease?(key: string): void;
  workReset?(): void;
  setAutoClose?(minutes: number): void;
  lastAutoClose?(): string;
}>('PyroHornsSystem');

/** Contadores de CPU de la app, sus hilos y sus procesos aparte (JSON), o null si el módulo no está. */
export const cpuSample = async (): Promise<string | null> => (native ? native.cpuSample() : null);

/** Cada trabajo del aviso, uno por uno, para que el lado nativo sepa qué hay en marcha aunque JavaScript esté detenido. Null si el módulo es viejo. */
export const nativeWork = native?.workHold && native.workRelease && native.workReset
  ? {
      hold: (key: string, label: string, route: string, awake: boolean, maxMs: number) => native.workHold!(key, label, route, awake, maxMs),
      release: (key: string) => native.workRelease!(key),
      reset: () => native.workReset!(),
    }
  : null;

/** Minutos del cierre automático (0 = nunca), guardados también del lado nativo. */
export const setAutoClose = (minutes: number): void => native?.setAutoClose?.(minutes);

/** El último cierre automático o con «Cerrar» («inactividad <ms>» o «boton <ms>»), o vacío. Se borra al leerlo. */
export const lastAutoClose = (): string => native?.lastAutoClose?.() ?? '';
