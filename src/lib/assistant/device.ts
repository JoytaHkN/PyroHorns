/** Acceso real al calendario y al reloj de Android (módulo nativo). */
import { Platform } from 'react-native';
import {
  addEvent,
  adjustBrightness,
  adjustVolume,
  deleteEvent,
  listEvents,
  dialNumber,
  findLauncherApp,
  launchApp,
  openCalendarAt,
  openWhatsApp,
  openWifiPanel,
  readRecentSms,
  recentNotifications,
  requestSmsPermission,
  sendSms,
  requestCalendarPermission,
  contactDetails,
  contactIndex,
  requestContactsPermission,
  setAlarm,
  showAlarms,
  setTimer,
  setTorch,
  startIntent,
  takeScreenshot,
} from '@pyrohorns/llama';
import type { CalendarEvent } from './agenda';
import { searchContactIndex, type ContactEntry } from './contact-search';
import { Alert, AppState } from 'react-native';
import { setDevice, setUiConfirm, type PhoneContact, type SavedEvent } from './run';

export function registerDevice() {
  if (Platform.OS !== 'android') return;
  // Un paso que envía, paga, borra o publica solo corre si el usuario lo confirma con la app a la vista.
  setUiConfirm((label) =>
    AppState.currentState !== 'active'
      ? Promise.resolve(false)
      : new Promise((resolve) =>
          Alert.alert('¿Tocar este botón?', `La rutina quiere tocar «${label}». Puede enviar, pagar, borrar o publicar.`, [
            { text: 'No', style: 'cancel', onPress: () => resolve(false) },
            { text: 'Sí, tocar', onPress: () => resolve(true) },
          ], { cancelable: true, onDismiss: () => resolve(false) }),
        ),
  );
  setDevice({
    async addEvent(title, start, end) {
      if (!(await requestCalendarPermission())) throw new Error('Sin permiso de calendario no puedo crear el evento.');
      // El módulo devuelve JSON: el id, el calendario y si está visible (P26-C3).
      return JSON.parse(await addEvent(title, start, end)) as SavedEvent;
    },
    async events(from, to) {
      if (!(await requestCalendarPermission())) throw new Error('Sin permiso de calendario no puedo leer tu agenda.');
      return JSON.parse(await listEvents(from, to)) as CalendarEvent[];
    },
    async contacts(name) {
      if (!(await requestContactsPermission())) throw new Error('Sin permiso de contactos no puedo buscar a esa persona.');
      // Se busca en toda la agenda por una parte del nombre o por sonido; luego se piden los datos de los candidatos.
      const found = searchContactIndex(name, JSON.parse(await contactIndex()) as ContactEntry[]);
      return found.length ? (JSON.parse(await contactDetails(found.map((c) => c.id))) as PhoneContact[]) : [];
    },
    dial: dialNumber,
    whatsapp: openWhatsApp,
    deleteEvent,
    setAlarm,
    setTimer,
    showAlarms: async () => showAlarms(),
    openCalendar: openCalendarAt,
    async openApp(name) {
      const raw = findLauncherApp([name]);
      if (!raw) return null;
      const app = JSON.parse(raw) as { package: string; label: string };
      return launchApp(app.package) ? app.label : null;
    },
    adjustVolume: async (direction) => adjustVolume(direction),
    adjustBrightness: async (direction) => adjustBrightness(direction),
    openWifiPanel: async () => openWifiPanel(),
    async readNotifications(limit) {
      return recentNotifications(limit);
    },
    async readSms(limit) {
      const permission = await requestSmsPermission();
      if (!permission.granted) throw new Error('Sin permiso de SMS no puedo leer tus mensajes.');
      return readRecentSms(limit);
    },
    launch: async (spec) => startIntent(spec),
    torch: async (on) => setTorch(on),
    screenshot: async () => takeScreenshot(),
    async sendSms(number, body) {
      const permission = await requestSmsPermission();
      if (!permission.granted) throw new Error('Sin permiso de SMS no puedo enviar mensajes.');
      return sendSms(number, body);
    },
  });
}
