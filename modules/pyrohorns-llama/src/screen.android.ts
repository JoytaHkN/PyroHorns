/** Texto de la pantalla que se tenía delante al llamar al asistente (solo en memoria; ver PyroHornsScreen.kt). */
import { requireNativeModule } from 'expo';

const native = requireNativeModule<{ screenText(maxAgeMs: number): string; clearScreenText(): void }>('PyroHornsScreen');

export const screenText = (maxAgeMs = 120_000): string => native.screenText(maxAgeMs);
export const clearScreenText = (): void => native.clearScreenText();
