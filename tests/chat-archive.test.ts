import { sweepAutoArchive } from '@/lib/chat-archive';
import { useChat } from '@/store/chat';
import { useSettings } from '@/store/settings';
import { check, done } from './helpers';

const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();
const conv = (id: string, updatedAt: number) => ({ id, title: id, projectId: null, createdAt: updatedAt, updatedAt, agent: { mode: 'general' as const, deep: false, modelId: 'x' }, messages: [] });

useChat.setState({ conversations: [conv('viejo', now - 40 * DAY), conv('activa', now - 50 * DAY), conv('nuevo', now)], activeId: 'activa' });
useSettings.setState({ archived: [], autoArchive: true, autoArchiveDays: 30, limitActiveChats: false });
const n1 = sweepAutoArchive(now);
check(n1 === 1 && useSettings.getState().archived.includes('viejo') && !useSettings.getState().archived.includes('activa'), 'archiva lo viejo pero nunca la conversación activa');

useChat.setState({ conversations: [conv('a', now - 3 * DAY), conv('b', now - 2 * DAY), conv('c', now - 1 * DAY), conv('activa', now)], activeId: 'activa' });
useSettings.setState({ archived: [], autoArchive: false, limitActiveChats: true, maxActiveChats: 1 });
const n2 = sweepAutoArchive(now);
check(n2 === 2 && useSettings.getState().archived.includes('a') && useSettings.getState().archived.includes('b') && !useSettings.getState().archived.includes('c'), 'con el límite, archiva las más antiguas hasta quedar dentro');

useSettings.setState({ autoArchive: false, limitActiveChats: false, archived: [] });
check(sweepAutoArchive(now) === 0, 'con las dos reglas apagadas, no toca nada');
done();
