/**
 * P071 (parte 2, función «resumen-doc»): orquesta el resumen de un documento (une el estado con la parte pura de `resumir-doc.ts`):
 * elige el modelo (de pago de Go por el reparto, o Claude si lo elegiste), lee los fragmentos, llama al agente y apunta el catastro.
 */
import { longAnswer } from './engine';
import { apuntarCatastro, modeloDeFuncion } from './reparto-run';
import { limpiarResumen, promptResumen, textoDeChunks } from './resumir-doc';
import { chunksOfDoc } from '@/store/chat';
import { useSettings } from '@/store/settings';
import type { Doc } from './documents';

export interface ResumenDoc {
  markdown: string;
  modelId: string;
  recortado: boolean;
}

/** Resume un documento. Devuelve null si no hay modelo de OpenCode (el usuario usa el suyo) o el documento no tiene texto. Lanza si el modelo falla. */
export async function resumirDocumento(doc: Doc, detallado: boolean, signal?: AbortSignal): Promise<ResumenDoc | null> {
  const modelId = useSettings.getState().funcionClaude?.['resumen-doc'] ? 'claude-code:plan' : modeloDeFuncion('resumen-doc')?.id;
  if (!modelId) return null;
  const chunks = await chunksOfDoc(doc.id);
  if (!chunks.length) return null;
  const { texto, recortado } = textoDeChunks(chunks);
  const raw = await longAnswer(promptResumen({ nombre: doc.name, texto, detallado, recortado }), {
    modelId,
    allowCloud: true,
    maxChars: detallado ? 4000 : 1800,
    ...(signal ? { signal } : {}),
  });
  const markdown = limpiarResumen(raw);
  if (!markdown) return null;
  apuntarCatastro('resumen-doc', modelId, { letrasIn: texto.length, letrasOut: markdown.length });
  return { markdown, modelId, recortado };
}
