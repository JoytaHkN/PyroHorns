/**
 * Preguntas sobre la propia app que un modelo pequeño contesta mal (visto el 2026-11-29: «cuántos modelos» → «LFM3 1.7B.»).
 * Las responde la app con lo que sabe, sin el modelo.
 */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export type AppQuestion = 'models' | 'images' | 'time' | 'calls';

const TIME = /^(?:(?:oye|hola|y|dime|sabes|me puedes decir|puedes decirme) )*(?:que (?:hora|dia|fecha) (?:es|tenemos)|a que estamos)(?: (?:hoy|ahora|en este momento))?$/;

/** Solo preguntar si puede: «¿puedes llamar a Ana?» es una orden y la resuelve la planilla. */
const CALLS = /^(?:(?:oye|hola|y|dime|pyrohorns) )*(?:tu )?(?:puedes|podrias|sabes|eres capaz de) (?:llamar|hacer llamadas|realizar llamadas)(?: (?:por telefono|telefonicas|desde (?:el|mi) telefono|tu|a mis contactos|a la gente|a alguien))*$/;

export function appQuestion(text: string): AppQuestion | null {
  const t = fold(text);
  const plain = t.replace(/[¿?¡!.,]/g, ' ').replace(/\s+/g, ' ').trim();
  if (TIME.test(plain)) return 'time';
  if (CALLS.test(plain)) return 'calls';
  if (/\bcuant[oa]s?\b[^.?!]*\bmodelos?\b[^.?!]*\b(memoria|celular|telefono|movil|tengo|tienes|mantienen|instalados|descargados)\b/.test(t)) return 'models';
  if (/\b(puedes|sabes)\b[^.?!]*\b(crear|generar|hacer|ver|leer)\b[^.?!]*\bimagen(es)?\b/.test(t)) return 'images';
  return null;
}

export function appAnswer(kind: AppQuestion, models: string[], now = new Date()): string {
  if (kind === 'time') {
    const day = now.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    return `Son las ${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')} del ${day}.`;
  }
  if (kind === 'calls') return 'Sí. Di o escribe «llama a» y el nombre (o usa «@llamar»): busco el contacto y abro el marcador para que llames.';
  if (kind === 'images')
    return 'Sí. Para crear una, escribe «@dibuja» y lo que quieras (se hace en el teléfono y tarda unos minutos). Para que vea una foto, adjúntala con el botón de imagen del chat: usa Qwen3-VL o MiniCPM-V con su complemento de visión.';
  if (!models.length) return 'No encuentro ningún modelo en el teléfono. Descárgalos o impórtalos en Modelos.';
  return `Tienes ${models.length} ${models.length === 1 ? 'modelo' : 'modelos'} en el teléfono:\n${models.map((m) => `- ${m}`).join('\n')}`;
}
