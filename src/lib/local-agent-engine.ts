/** Une el bucle del Agente local (lib/local-agent.ts) con el motor de llama.cpp de la app. */
import { LOCAL_MODELS, contextTokens, type LocalModel } from '@/data/models';
import { locateModel } from '@/lib/native';
import type { Generate } from '@/lib/local-agent';
import { LlamaProvider } from '@/providers/llama';

/** Modelos del teléfono que sirven para el agente: de chat, ya descargados. */
export const phoneAgentModels = (): LocalModel[] => LOCAL_MODELS.filter((m) => (m.kind ?? 'chat') === 'chat' && !m.id.endsWith('-libre') && !m.cloud && !m.localAgent && locateModel(m.file) !== null);

/** Por qué no se puede usar el modelo elegido (o null si está listo). */
export function phoneModelProblem(id: string | undefined): string | null {
  if (!id) return 'Elige un modelo del teléfono en las opciones del Taller (☰ → Opciones → Agente local).';
  const m = LOCAL_MODELS.find((x) => x.id === id);
  if (!m) return 'Ese modelo ya no está en la lista: elige otro en las opciones del Taller.';
  if (!locateModel(m.file)) return `Descarga «${m.name}» en Modelos antes de usarlo.`;
  return null;
}

/** El modelo del teléfono como generador de texto: sin razonamiento, con el contexto por defecto del modelo. */
export function phoneGenerate(m: LocalModel): Generate {
  return async (messages, signal, onToken) => {
    let out = '';
    const stream = LlamaProvider.stream(messages, { modelId: m.id, mode: 'code', deep: false, contextTokens: contextTokens(m, false, false), ...(signal ? { signal } : {}) });
    for await (const ev of stream) {
      if (ev.type === 'token') {
        out += ev.text;
        onToken(ev.text);
      } else if (ev.type === 'text_replace') out = ev.text;
      else if (ev.type === 'error') throw new Error(ev.message);
    }
    return out;
  };
}
