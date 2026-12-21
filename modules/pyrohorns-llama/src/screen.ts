/** Fuera de Android no hay pantalla del asistente que leer. */
export const screenText = (_maxAgeMs = 120_000): string => '';
export const clearScreenText = (): void => {};
export const uiTap = (_text: string): boolean => false;
export const uiType = (_text: string): boolean => false;
export const uiBack = (): boolean => false;
export const uiTexts = (): string => '';
