/**
 * Un aviso en el celular (el mismo canal de «Terminó»: «Tareas terminadas», que se silencia en los ajustes de Android). Tocarlo abre la
 * app en `route` (ver `lib/notice-route.ts`). Fuera de Android no hace nada; si el aviso no se puede mostrar (sin permiso, sin módulo),
 * se calla: quien lo manda ya dejó el aviso en el chat.
 */
import { showDone } from '@pyrohorns/llama/src/automations';
import { Platform } from 'react-native';

export function phoneNotice(id: string, title: string, text: string, route: string): void {
  if (Platform.OS !== 'android') return;
  try {
    showDone(id, title, text, route);
  } catch {
    // Nada que hacer: el aviso del chat ya está.
  }
}
