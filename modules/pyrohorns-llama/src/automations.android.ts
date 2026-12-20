/** v1 etapa 5: avisos de las tareas programadas. */
import { requireNativeModule } from 'expo';

const native = requireNativeModule<{
  scheduleAutomation(id: string, title: string, hour: number, minute: number, weekdays: boolean): void;
  cancelAutomation(id: string): void;
  takeAutomation(): string | null;
  scheduleResume(path: string, at: number, route: string): void;
  cancelResume(path: string): void;
  scheduleNotice(id: string, title: string, text: string, at: number, repeatDaily: boolean, route: string): void;
  cancelNotice(id: string): void;
  showDone(id: string, title: string, text: string, route: string): void;
  setFinanceWidget(spent: string, balance: string, day: string): void;
  setNotesWidget(json: string): void;
  addListener(event: 'onResume', listener: () => void): { remove(): void };
}>('PyroHornsAutomations');

export const scheduleAutomation = (id: string, title: string, hour: number, minute: number, weekdays: boolean) =>
  native.scheduleAutomation(id, title, hour, minute, weekdays);
export const cancelAutomation = (id: string) => native.cancelAutomation(id);
export const takeAutomation = () => native.takeAutomation();
export const scheduleResume = (path: string, at: number, route: string) => native.scheduleResume(path, at, route);
export const cancelResume = (path: string) => native.cancelResume(path);
export const scheduleNotice = (id: string, title: string, text: string, at: number, repeatDaily: boolean, route: string) => native.scheduleNotice(id, title, text, at, repeatDaily, route);
export const cancelNotice = (id: string) => native.cancelNotice(id);
export const showDone = (id: string, title: string, text: string, route: string) => native.showDone(id, title, text, route);
export const setNotesWidget = (json: string) => native.setNotesWidget(json);
export const setFinanceWidget = (spent: string, balance: string, day: string) => native.setFinanceWidget(spent, balance, day);
export const addResumeListener = (listener: () => void) => native.addListener('onResume', listener);
