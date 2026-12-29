/**
 * «Elegir agente» (F5 del plan de metodología, 2026-12-21): una guía corta por agente con los cuatro pasos de siempre —instalar,
 * iniciar sesión, aplicar la metodología y usarlo— sin cambiar nada de lo que ya hacen las otras pantallas. Puro.
 */
export type GuideId = 'claude' | 'codex' | 'opencode' | 'openrouter' | 'agy' | 'dsh' | 'cloud' | 'local';
export type StepId = 'install' | 'login' | 'method' | 'use';

export interface Guide {
  id: GuideId;
  label: string;
  emoji: string;
  /** Una línea: para qué sirve. */
  what: string;
  /** Qué hace falta (cuenta, clave, modelo). */
  needs: string;
  /** Cómo trabajar gratis con él, o null si no se puede. Siempre con la advertencia de cupos y de que el código pasa por el proveedor. */
  free: string | null;
  /** Pasos que aplican a este agente, en orden. */
  steps: StepId[];
}

export const GUIDES: Guide[] = [
  { id: 'claude', label: 'Claude Code', emoji: '🟠', what: 'El agente con chat propio del Taller: planifica, edita y ejecuta.', needs: 'Tu cuenta de Claude (suscripción o consola).', free: 'Con un proxy gratuito (Explorar → Metodología); los modelos son más débiles y con cupos.', steps: ['install', 'login', 'method', 'use'] },
  { id: 'codex', label: 'Codex', emoji: '🟢', what: 'El agente de OpenAI en la terminal del Taller.', needs: 'Tu cuenta de ChatGPT.', free: null, steps: ['install', 'login', 'method', 'use'] },
  { id: 'opencode', label: 'OpenCode', emoji: '🟣', what: 'Agente abierto con modelos «Gratis» de OpenCode Zen.', needs: 'Nada para los modelos gratis (sin cuenta puede responder 429).', free: 'Elige un modelo «Free» de OpenCode Zen: sin tarjeta, con cupos que cambian y tu código pasa por ese proveedor.', steps: ['install', 'method', 'use'] },
  { id: 'openrouter', label: 'OpenRouter', emoji: '🟠', what: 'Agente en la nube con acceso a modelos gratuitos y de pago de OpenRouter.', needs: 'Tu clave de API de OpenRouter en Perfil → Agente en la nube.', free: 'Modelos «:free» con cuenta gratis y sin tarjeta (con cupo diario que puede cambiar).', steps: ['login', 'method', 'use'] },
  { id: 'agy', label: 'Antigravity', emoji: '🔵', what: 'Agente de Google; aquí siempre en modo plan (conversa y planifica).', needs: 'Tu cuenta de Google al abrirlo.', free: null, steps: ['install', 'method', 'use'] },
  { id: 'dsh', label: 'DeepSeek Harness', emoji: '🐋', what: 'El entorno de agentes abierto de DeepSeek (MIT): lee, edita y ejecuta en el proyecto con el modelo que elijas.', needs: 'Tu clave de DeepSeek, o cualquier modelo de «Agente en la nube» (también sin clave: OpenCode Zen gratis) o un servidor local del teléfono.', free: 'Elige un modelo gratis de OpenCode Zen o uno local; los de la nube pasan tu código por el proveedor y tienen cupos.', steps: ['install', 'use'] },
  { id: 'cloud', label: 'Nube (API)', emoji: '☁️', what: 'Agente propio de la app que habla con el proveedor que elijas, sin terminal.', needs: 'Una clave de API (Gemini, OpenRouter, NVIDIA…) en Perfil → Agente en la nube.', free: 'Gemini, OpenRouter y OpenCode Zen tienen cupos gratuitos; cambian sin aviso.', steps: ['login', 'method', 'use'] },
  { id: 'local', label: 'Agente local', emoji: '🧠', what: 'Un modelo de tu teléfono o de tu PC trabaja como agente.', needs: 'Un modelo ya descargado (teléfono) o el motor de «Mi PC».', free: 'Es gratis y no sale de tus equipos; resuelve tareas cortas y guiadas.', steps: ['method', 'use'] },
];

export const STEP_LABEL: Record<StepId, string> = {
  install: 'Instalar',
  login: 'Iniciar sesión o poner la clave',
  method: 'Aplicar la metodología (mapa del proyecto)',
  use: 'Usarlo en el Taller',
};

export const guideOf = (id: GuideId): Guide => GUIDES.find((g) => g.id === id)!;
