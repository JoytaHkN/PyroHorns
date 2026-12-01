/** «Preguntar en Google»: abre el navegador con la pregunta. La app no lee la respuesta (P53-A). */
import { Linking } from 'react-native';
import { setWebAnswerer } from '@/lib/engine';
import { useSettings } from '@/store/settings';
import { googleUrl, type WebAnswer } from './engines';

export async function openGoogle(question: string): Promise<WebAnswer> {
  const url = googleUrl(question);
  await Linking.openURL(url);
  return { text: 'Abrí la pregunta en Google en tu navegador.', sources: [{ title: 'Búsqueda en Google', url }] };
}

export function registerWebSearch() {
  setWebAnswerer(async (question) => {
    if (useSettings.getState().searchEngine !== 'google-browser') return null;
    return { engine: 'google-browser', ...(await openGoogle(question)) };
  });
}
