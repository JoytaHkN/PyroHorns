/** Fuera de Android no hay avisos. */
export const scheduleAutomation = (_id: string, _title: string, _hour: number, _minute: number, _weekdays: boolean) => {};
export const cancelAutomation = (_id: string) => {};
export const takeAutomation = (): string | null => null;
export const scheduleResume = (_path: string, _at: number, _route: string) => {};
export const cancelResume = (_path: string) => {};
export const addResumeListener = (_listener: () => void) => ({ remove: () => {} });
export const scheduleNotice = (_id: string, _title: string, _text: string, _at: number, _repeatDaily: boolean, _route: string) => {};
export const cancelNotice = (_id: string) => {};
export const showDone = (_id: string, _title: string, _text: string, _route: string) => {};
export const setNotesWidget = (_json: string) => {};
export const setFinanceWidget = (_spent: string, _balance: string, _day: string) => {};
