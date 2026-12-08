/** v1 etapa 5: avisos de las tareas programadas. */
import { requireNativeModule } from 'expo';

const native = requireNativeModule<{
  scheduleAutomation(id: string, title: string, hour: number, minute: number, weekdays: boolean): void;
  cancelAutomation(id: string): void;
  takeAutomation(): string | null;
}>('PyroHornsAutomations');

export const scheduleAutomation = (id: string, title: string, hour: number, minute: number, weekdays: boolean) =>
  native.scheduleAutomation(id, title, hour, minute, weekdays);
export const cancelAutomation = (id: string) => native.cancelAutomation(id);
export const takeAutomation = () => native.takeAutomation();
