// SMO-6: NotificationManager — notificaciones del SMO al usuario.
// Eventos técnicos van a diag('smo', …). Las notificaciones al usuario usan Alert (componente propio).
// Nunca incluir credenciales en las notificaciones (S5-B, S9).
// Persiste en AsyncStorage; se restaura en startup.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { diag } from '../diag-log';

export type SmoEventType =
  | 'failover'
  | 'recovery'
  | 'budget_warning'
  | 'budget_exceeded'
  | 'quota_warning'
  | 'degraded_mode'
  | 'auth_required'
  | 'auth_revoked'
  | 'provider_error'
  | 'operation_settled';

export interface SmoNotification {
  type: SmoEventType;
  title: string;
  message: string;
  timestamp: number;
  data?: Record<string, unknown>;
}

const MAX_HISTORY = 50;
const STORAGE_KEY = 'pyrohorns-smo-notifications';
const history: SmoNotification[] = [];
const listeners: ((n: SmoNotification) => void)[] = [];
let persistQueued = false;
let lastErrorKey = '';

function schedulePersist(): void {
  if (persistQueued) return;
  persistQueued = true;
  queueMicrotask(() => {
    persistQueued = false;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(history.slice(-MAX_HISTORY))).catch(() => {});
  });
}

export const notificationManager = {
  emit(type: SmoEventType, title: string, message: string, data?: Record<string, unknown>): void {
    // Deduplicación: no emitir la misma notificación de error dos veces seguidas.
    const key = `${type}:${title}:${message}`;
    if (type === 'provider_error' && key === lastErrorKey) return;
    if (type === 'provider_error') lastErrorKey = key;
    else lastErrorKey = '';

    const n: SmoNotification = { type, title, message, timestamp: Date.now(), data };
    history.push(n);
    if (history.length > MAX_HISTORY) history.shift();
    diag('smo', type, { title, message, ...data });
    schedulePersist();
    for (const cb of listeners) cb(n);
  },

  failover(from: string, to: string, reason: string): void {
    this.emit('failover', 'Cambio de proveedor', `De ${from} a ${to}: ${reason}`, { from, to });
  },

  recovery(provider: string, model: string): void {
    this.emit('recovery', 'Proveedor gratuito recuperado', `Volviendo a ${provider} (${model}).`, { provider, model });
  },

  budgetWarning(remaining: number, total: number): void {
    this.emit('budget_warning', 'Presupuesto bajo', `Quedan ${remaining.toFixed(2)} USD de ${total.toFixed(2)} USD.`, { remaining, total });
  },

  budgetExceeded(scope: string): void {
    this.emit('budget_exceeded', 'Presupuesto agotado', `Se agotó el presupuesto de ${scope}.`, { scope });
  },

  degradedMode(level: number, reason: string): void {
    this.emit('degraded_mode', `Modo degradado (nivel ${level})`, reason, { level });
  },

  authRequired(model: string, provider: string): void {
    this.emit('auth_required', 'Autorización requerida', `El modelo ${model} de ${provider} requiere autorización económica.`, { model, provider });
  },

  providerError(provider: string, error: string): void {
    this.emit('provider_error', `Error de ${provider}`, error, { provider });
  },

  recent(count = 10): SmoNotification[] {
    return history.slice(-count);
  },

  all(): SmoNotification[] {
    return [...history];
  },

  onNotification(cb: (n: SmoNotification) => void): () => void {
    listeners.push(cb);
    return () => {
      const idx = listeners.indexOf(cb);
      if (idx >= 0) listeners.splice(idx, 1);
    };
  },

  async restore(): Promise<void> {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw) as SmoNotification[];
      if (Array.isArray(data)) {
        for (const n of data) {
          if (n && n.type && n.timestamp) history.push(n);
        }
      }
    } catch { /* corrupto o inexistente */ }
  },

  clear(): void {
    history.length = 0;
    schedulePersist();
  },
};
