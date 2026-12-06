/**
 * Preguntas sobre la propia app que un modelo pequeño contesta mal (visto el 2026-11-29: «cuántos modelos» → «LFM3 1.7B.»).
 * Las responde la app con lo que sabe, sin el modelo.
 */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export type AppQuestion = 'models' | 'images' | 'time';

const TIME = /^(?:(?:oye|hola|y|dime|sabes|me puedes decir|puedes decirme) )*(?:que (?:hora|dia|fecha) (?:es|tenemos)|a que estamos)(?: (?:hoy|ahora|en este momento))?$/;

export function appQuestion(text: string): AppQuestion | null {
  const t = fold(text);
  if (TIME.test(t.replace(/[¿?¡!.,]/g, ' ').replace(/\s+/g, ' ').trim())) return 'time';
  if (/\bcuant[oa]s?\b[^.?!]*\bmodelos?\b[^.?!]*\b(memoria|celular|telefono|movil|tengo|tienes|mantienen|instalados|descargados)\b/.test(t)) return 'models';
  if (/\b(puedes|sabes)\b[^.?!]*\b(crear|generar|hacer|ver|leer)\b[^.?!]*\bimagen(es)?\b/.test(t)) return 'images';
  return null;
}

export function appAnswer(kind: AppQuestion, models: string[], now = new Date()): string {
  if (kind === 'time') {
    const day = now.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    return `Son las ${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')} del ${day}.`;
  }
  if (kind === 'images')
    return 'Sí. Para crear una, escribe «@dibuja» y lo que quieras (se hace en el teléfono y tarda unos minutos). Para que vea una foto, adjúntala con el botón de imagen del chat: usa Qwen3-VL o MiniCPM-V con su complemento de visión.';
  if (!models.length) return 'No encuentro ningún modelo en el teléfono. Descárgalos o impórtalos en Modelos.';
  return `Tienes ${models.length} ${models.length === 1 ? 'modelo' : 'modelos'} en el teléfono:\n${models.map((m) => `- ${m}`).join('\n')}`;
}
