/** Fuera de Android no hay contadores de CPU del proceso. */
export const cpuSample = async (): Promise<string | null> => null;

/** P108: fuera de Android no hay servicio en primer plano ni cierre automático. */
export const nativeWork: { hold(key: string, label: string, route: string, awake: boolean, maxMs: number): void; release(key: string): void; reset(): void } | null = null;
export const setAutoClose = (_minutes: number): void => {};
export const lastAutoClose = (): string => '';
