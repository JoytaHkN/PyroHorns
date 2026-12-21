/** Texto de la pantalla que se tenía delante al llamar al asistente (solo en memoria; ver PyroHornsScreen.kt). */
import { requireNativeModule } from 'expo';

const native = requireNativeModule<{
  screenText(maxAgeMs: number): string;
  clearScreenText(): void;
  uiTap(text: string): boolean;
  uiType(text: string): boolean;
  uiBack(): boolean;
  uiTexts(): string;
}>('PyroHornsScreen');

export const screenText = (maxAgeMs = 120_000): string => native.screenText(maxAgeMs);
export const clearScreenText = (): void => native.clearScreenText();

/** Pasos dentro de otras apps (necesitan el servicio de accesibilidad de PyroHorns encendido). */
export const uiTap = (text: string): boolean => native.uiTap(text);
export const uiType = (text: string): boolean => native.uiType(text);
export const uiBack = (): boolean => native.uiBack();
export const uiTexts = (): string => native.uiTexts();
