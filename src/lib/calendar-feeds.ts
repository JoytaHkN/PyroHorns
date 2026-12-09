/** Suscripciones a calendarios por enlace (.ics). El enlace de Google u Outlook es un secreto: se guarda en el almacén seguro de Android. */
import * as SecureStore from 'expo-secure-store';
import { applyFeed, feedPrefix, feedUrl, parseIcs, toAgenda } from './ics';
import type { AgendaEvent } from '@/types/chat';

const KEY = 'pyrohorns-calendar-feeds';
const MAX_BYTES = 3_000_000;

export interface Feed {
  url: string;
  name: string;
}

export async function getFeeds(): Promise<Feed[]> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    return raw ? (JSON.parse(raw) as Feed[]) : [];
  } catch {
    return [];
  }
}
export const saveFeeds = (feeds: Feed[]) => SecureStore.setItemAsync(KEY, JSON.stringify(feeds));

/** Nombre para mostrar sin revelar el enlace completo. */
export const feedName = (url: string) => {
  try {
    return `${new URL(url).hostname} · …${url.slice(-6)}`;
  } catch {
    return 'Calendario';
  }
};

/** Baja un calendario y devuelve sus eventos ya como eventos de la agenda. */
export async function readFeed(url: string, now: number): Promise<AgendaEvent[]> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 20_000);
  try {
    const res = await fetch(url, { signal: abort.signal, headers: { Accept: 'text/calendar' } });
    if (!res.ok) throw new Error(`El servidor respondió ${res.status}.`);
    const text = await res.text();
    if (text.length > MAX_BYTES) throw new Error('El calendario es demasiado grande.');
    if (!text.includes('BEGIN:VCALENDAR')) throw new Error('El enlace no es un calendario .ics.');
    return toAgenda(parseIcs(text), url, now);
  } finally {
    clearTimeout(timer);
  }
}

export { applyFeed, feedPrefix, feedUrl };
