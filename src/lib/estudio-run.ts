/**
 * P061 (D): ejecuta una tarea de estudio (chat del cuaderno, estudio, apunte…) con el modelo elegido para ese cuaderno o asignatura.
 * En «Automático» prueba OpenCode, luego Claude Code y al final el modelo del chat; si uno falla antes de terminar, pasa al siguiente.
 */
import { cliInstalled } from '@pyrohorns/llama/src/terminal';
import { modelById } from '@/data/models';
import { useLocalAgents } from '@/store/local-agents';
import { modeloDe } from '@/store/estudio-modelo';
import { activeModelId, useSettings } from '@/store/settings';
import { diag } from './diag-log';
import { errorSummary } from './log';
import { CONTEXTO_AGENTE, CONTEXTO_TELEFONO, ESTUDIO_CHAT, cadenaEstudio, esAgente, opcionesEstudio, type Disponibles } from './estudio-modelo';
import { apuntarCatastro, modeloDeFuncion } from './reparto-run';
import type { Funcion } from './smo/reparto';

/** P071 (parte 2): a qué función de la modalidad corresponde una tarea de la cadena de «Estudia con…» (para el reparto y el catastro). */
const funcionDeEstudio = (nombre: string): Funcion => (nombre === 'ubicar-foto' ? 'ubicar-foto' : nombre === 'describir-foto' ? 'describir-foto' : nombre === 'explicar-diagnostico' ? 'explicar-diagnostico' : 'estudio');
import type { WheelOption } from './model-wheel';

const instalado = (cli: 'opencode' | 'claude'): boolean => {
  try {
    return cliInstalled(cli);
  } catch {
    return false;
  }
};

export function disponibles(): Disponibles {
  const la = useLocalAgents.getState();
  return { openCode: la.openCode, openCodeInstalado: instalado('opencode'), claudeInstalado: instalado('claude'), recientes: la.recents };
}

/** El modelo elegido en el chat general. */
export function modeloDelChat(): { id: string; nombre: string; grande: boolean } {
  const id = activeModelId(useSettings.getState());
  const m = modelById(id);
  return { id, nombre: m.name, grande: !!m.cloud || !!m.localAgent };
}

export const opciones = (): WheelOption[] => opcionesEstudio(disponibles(), { nombre: modeloDelChat().nombre });

/** Un intento: con qué modelo, cuánto material le cabe y cómo se llama. */
export interface Turno {
  /** Sin valor: el modelo del chat. */
  modelId?: string;
  contexto: number;
  etiqueta: string;
}

export function turnosDe(nombre: string): Turno[] {
  const chat = modeloDelChat();
  // P071 (parte 2): el modelo de OpenCode que manda el Reparto para esta función (Ubicar/Describir foto usan visión; lo demás, material largo).
  const repartoOc = modeloDeFuncion(funcionDeEstudio(nombre))?.id;
  return cadenaEstudio(modeloDe(nombre), disponibles(), repartoOc).map((id): Turno => {
    if (id === ESTUDIO_CHAT) return { contexto: chat.grande ? CONTEXTO_AGENTE : CONTEXTO_TELEFONO, etiqueta: chat.nombre };
    const m = modelById(id);
    const grande = esAgente(id) || !!m.cloud || !!m.localAgent;
    return { modelId: id, contexto: grande ? CONTEXTO_AGENTE : CONTEXTO_TELEFONO, etiqueta: m.id === id ? m.name : id };
  });
}

/** Opciones de `longAnswer` para un turno: el modelo elegido y, como lo eligió el usuario, también la nube (decisión de P061). */
export const opcionesTurno = (t: Turno): { modelId?: string; allowCloud: true } => ({ ...(t.modelId ? { modelId: t.modelId } : {}), allowCloud: true });

/**
 * Prueba la tarea con cada modelo de la cadena. `run` devuelve null si ese modelo no sirve (sigue con el siguiente) y lanza si falla.
 * `onTurno` avisa con qué modelo se está intentando (para mostrarlo).
 */
export async function conEstudio<T>(nombre: string, run: (t: Turno) => Promise<T | null>, o: { signal?: AbortSignal; onTurno?: (t: Turno) => void } = {}): Promise<{ valor: T; turno: Turno }> {
  const turnos = turnosDe(nombre);
  let ultimo: unknown = null;
  for (const [i, t] of turnos.entries()) {
    if (o.signal?.aborted) break;
    o.onTurno?.(t);
    try {
      const valor = await run(t);
      if (valor !== null) {
        // P071 (parte 2): apunta en el catastro con qué modelo de la modalidad (OpenCode/Claude) se resolvió, y si hubo relevo.
        if (t.modelId && esAgente(t.modelId)) apuntarCatastro(funcionDeEstudio(nombre), t.modelId, { reintento: i > 0 });
        return { valor, turno: t };
      }
      ultimo = new Error(`${t.etiqueta} no está disponible para estudiar.`);
    } catch (e) {
      if (o.signal?.aborted) throw e;
      ultimo = e;
      if (i < turnos.length - 1) diag('estudio_relevo', 'fallo', { modelo: t.etiqueta, error: errorSummary(e) });
    }
  }
  if (o.signal?.aborted) throw Object.assign(new Error('Cancelado'), { name: 'AbortError' });
  throw ultimo instanceof Error ? ultimo : new Error('No hay un modelo disponible para estudiar.');
}
