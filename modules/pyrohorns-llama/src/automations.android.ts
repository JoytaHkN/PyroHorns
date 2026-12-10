/** v1 etapa 5: avisos de las tareas programadas. */
import { requireNativeModule } from 'expo';

const native = requireNativeModule<{
  scheduleAutomation(id: string, title: string, hour: number, minute: number, weekdays: boolean): void;
  cancelAutomation(id: string): void;
  takeAutomation(): string | null;
  scheduleResume(path: string, at: number, route: string): void;
  cancelResume(path: string): void;
  addListener(event: 'onResume', listener: () => void): { remove(): void };
}>('PyroHornsAutomations');

export const scheduleAutomation = (id: string, title: string, hour: number, minute: number, weekdays: boolean) =>
  native.scheduleAutomation(id, title, hour, minute, weekdays);
export const cancelAutomation = (id: string) => native.cancelAutomation(id);
export const takeAutomation = () => native.takeAutomation();
export const scheduleResume = (path: string, at: number, route: string) => native.scheduleResume(path, at, route);
export const cancelResume = (path: string) => native.cancelResume(path);
export const addResumeListener = (listener: () => void) => native.addListener('onResume', listener);
