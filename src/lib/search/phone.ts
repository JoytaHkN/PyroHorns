/** Las búsquedas que dan la respuesta hecha, en el teléfono (P53): Gemini con tu clave, Google oculto o el navegador. */
import { fetch as expoFetch } from 'expo/fetch';
import { Linking, Platform } from 'react-native';
import { cloudAvailable, getCloudKey } from '@/lib/cloud';
import { setWebAnswerer } from '@/lib/engine';
import { useSettings } from '@/store/settings';
import { pageText } from '@pyrohorns/llama';
import { AnswerError, askGemini, cleanGoogle, givesResults, googleUrl, type SearchEngine, type WebAnswer } from './engines';
import { diag } from '@/lib/diag-log';

const GOOGLE_TIMEOUT = 25_000;

export async function answerWith(engine: 'gemini' | 'google-app' | 'google-browser', question: string, signal?: AbortSignal): Promise<WebAnswer> {
  const url = googleUrl(question);
  if (engine === 'google-browser') {
    await Linking.openURL(url);
    return { text: 'Abrí la pregunta en Google en tu navegador.', sources: [{ title: 'Búsqueda en Google', url }] };
  }
  if (engine === 'gemini') {
    const key = cloudAvailable ? await getCloudKey('google') : null;
    if (!key) throw new AnswerError('Falta la clave de Google. Añádela en Ajustes → Agente en la nube → Google (Gemini).');
    return askGemini(question, key, useSettings.getState().geminiModel, expoFetch as unknown as Parameters<typeof askGemini>[3], new Date(), signal);
  }
  if (Platform.OS !== 'android') throw new AnswerError('Solo en la app de Android.');
  const page = JSON.parse(await pageText(url, GOOGLE_TIMEOUT)) as { url: string; text: string };
  return { text: cleanGoogle(page.url, page.text, question), sources: [{ title: 'Búsqueda en Google', url }] };
}

/** En «Automática», una clave que Google rechaza no se vuelve a probar hasta reabrir la app (≈ 1 s perdido cada vez). */
let rejected = '';

export function registerWebSearch() {
  setWebAnswerer(async (question, signal) => {
    const engine = useSettings.getState().searchEngine;
    if (givesResults(engine)) return null;
    if (engine === 'auto') {
      // Gemini solo si hay clave; si falla, siguen los buscadores sin clave.
      const key = cloudAvailable ? await getCloudKey('google') : null;
      const tried = `${key}|${useSettings.getState().geminiModel}`;
      if (!key || rejected === tried) return null;
      try {
        return { engine: 'gemini' as const, ...(await answerWith('gemini', question, signal)) };
      } catch (e) {
        if (signal.aborted) throw e;
        if (e instanceof Error && /error (400|401|403|404)/.test(e.message)) rejected = tried;
        diag('internet', 'gemini_fallo', { error: e instanceof Error ? e.message : 'desconocido' });
        return null;
      }
    }
    const direct = engine as 'gemini' | 'google-app' | 'google-browser';
    return { engine: direct, ...(await answerWith(direct, question, signal)) };
  });
}
