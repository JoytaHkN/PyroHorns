/** Abre la conversación del aviso. Solo lo que la app ya conoce: el aviso podría venir manipulado por otra app. */
import { router } from 'expo-router';
import { useChat } from '@/store/chat';
import { useSettings } from '@/store/settings';
import { visit } from '@/store/visits';
import { parseRoute } from './notice-route';

export function openNoticeRoute(raw: string): void {
  const route = parseRoute(raw);
  if (!route) return;
  if (route.screen === 'chat') {
    if (!useChat.getState().conversations.some((c) => c.id === route.id)) return;
    visit(route.id);
    router.navigate('/chat');
  } else if (route.screen === 'transmitir') {
    router.navigate('/transmitir');
  } else if (route.screen === 'finanzas') {
    router.navigate(route.tab ? { pathname: '/finanzas', params: { tab: route.tab, n: String(Date.now()) } } : '/finanzas');
  } else if (route.screen === 'nota') {
    // Solo si la nota existe: un aviso viejo de una nota borrada no abre una pantalla vacía.
    if (useChat.getState().items.some((i) => i.id === route.id)) router.push({ pathname: '/note', params: { id: route.id } });
  } else if (route.screen === 'nota-nueva') {
    router.push({ pathname: '/note', params: route.lista ? { lista: '1' } : {} });
  } else if (route.screen === 'notas') {
    router.navigate('/agenda');
  } else if (route.screen === 'materia') {
    router.push({ pathname: '/materia-drive', params: route.auto ? { auto: '1' } : {} });
  } else if (route.path in useSettings.getState().agentSessions) {
    router.push({ pathname: '/taller-chat', params: { path: route.path, name: route.path.split('/').pop() ?? '' } });
  }
}
