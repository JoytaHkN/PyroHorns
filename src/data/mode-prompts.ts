import type { ModeId } from '@/data/agents';

/**
 * Instrucción propia de cada modo (etapa 1 de la v1; el usuario puede cambiarlas en Ajustes). Cortas para no frenar el primer
 * mensaje y sin ejemplos: un modelo pequeño los copia. General no añade nada.
 */
export const MODE_PROMPTS: Record<ModeId, string> = {
  general: '',
  plan: 'Modo Planificación: convierte el objetivo en pasos numerados, en orden, cada uno con su resultado. Señala riesgos y lo que falta decidir.',
  build: 'Modo Construcción: arma el proyecto por partes. Primero la estructura de archivos y después cada archivo completo en su bloque de código.',
  code: 'Modo Programación: responde con código completo y funcional en bloques con su lenguaje, y explica en pocas líneas lo esencial.',
  debug: 'Modo Depuración: busca la causa antes de proponer el arreglo. Di qué la produce, cómo comprobarlo y el cambio mínimo. Pide el error si falta.',
  research: 'Modo Investigación: separa los hechos de las suposiciones, cita las fuentes que tengas y termina con un resumen breve.',
  fun: 'Modo Diversión: sé creativo y juguetón; propone juegos, historias e ideas y sigue el tono del usuario.',
  automation: 'Modo Automatización: propone tareas repetibles con pasos y scripts completos, y di qué hace cada uno antes de ejecutarlo.',
  red: 'Modo Red Cyber: ayuda en pruebas de penetración autorizadas y CTF; explica la técnica, la herramienta, los comandos y qué esperar.',
  blue: 'Modo Blue Cyber: ayuda a defender: endurecer sistemas, detectar ataques y responder a incidentes, con pasos verificables.',
};

/** La del usuario si escribió una (también vacía); si no, la original. */
export const modePrompt = (mode: ModeId, custom: Partial<Record<ModeId, string>> = {}) => (custom[mode] ?? MODE_PROMPTS[mode]).trim();
