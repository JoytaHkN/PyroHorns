/**
 * Guion de la Autoprueba (P38): una frase por línea, `[globo: |voz: ]frase [=> esperado [!texto que no debe salir]]`.
 * `<contacto>` y `<parte>` se rellenan con un contacto del teléfono; en el informe se quedan como marcas (S9).
 */
export type Kind =
  | 'llamada'
  | 'elegir'
  | 'pregunta'
  | 'respuesta'
  | 'evento'
  | 'nota'
  | 'tarea'
  | 'alarma'
  | 'temporizador'
  | 'calendario'
  | 'correo'
  | 'modelo'
  | 'internet'
  | 'error';

export interface Step {
  /** La frase tal como está escrita, con sus marcas: es lo que va al informe. */
  line: string;
  phrase: string;
  web: boolean;
  voice: boolean;
  expect?: Kind;
  forbid?: string;
}

/** Frases del bloque A de `docs/guion-prueba.md`; se cambian creando `APK IA/pruebas/guion.txt`. */
export const DEFAULT_SCRIPT = `# Escritas
¿Puedes llamar por teléfono? => modelo !no tengo acceso
puedes llamar a <contacto> => llamada
quiero llamar a <contacto> => llamada
llama a <parte> => elegir
llama a P => pregunta
anota comprar pan => nota
agenda dentista mañana a las 10 => evento
abre el calendario del 17 de septiembre => calendario
qué hora es => respuesta
pon una alarma a las 7 => alarma
necesito que organices una reunión con el equipo el viernes => modelo
Escribe un título y una palabra en cursiva sobre Linux => modelo
dame un script en Python que ordene fotos por fecha => modelo
globo: cuáles son los comandos más usados de Linux => internet
# Como en el modo de voz
voz: busca en internet qué es Linux => internet
voz: llama a <parte> => elegir
voz: agenda dentista mañana a las 10. => evento
`;

export function parseScript(text: string): Step[] {
  const steps: Step[] = [];
  for (const raw of text.split('\n')) {
    let line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    let expect: Kind | undefined;
    let forbid: string | undefined;
    const arrow = line.match(/^(.*?)\s*=>\s*(\p{L}+)(?:\s*!\s*(.+))?$/u);
    if (arrow) {
      line = arrow[1]!.trim();
      expect = arrow[2]!.toLowerCase() as Kind;
      forbid = arrow[3]?.trim().toLowerCase();
    }
    const mark = line.match(/^(globo|voz)\s*:\s*(.+)$/i);
    const phrase = mark ? mark[2]!.trim() : line;
    if (!phrase) continue;
    steps.push({
      line,
      phrase,
      web: mark?.[1]?.toLowerCase() === 'globo',
      voice: mark?.[1]?.toLowerCase() === 'voz',
      ...(expect ? { expect } : {}),
      ...(forbid ? { forbid } : {}),
    });
  }
  return steps;
}

export const needsContact = (step: Step) => /<(contacto|parte)>/.test(step.phrase);

/** `<parte>`: el comienzo de la primera palabra, sin llegar a escribirla entera. */
export function partOf(name: string): string {
  const first = name.split(/[^\p{L}\p{N}]+/u).find(Boolean) ?? name;
  return first.slice(0, Math.max(2, Math.min(3, first.length - 1)));
}

export const fillContact = (phrase: string, name: string) => phrase.replace(/<contacto>/g, name).replace(/<parte>/g, partOf(name));

/** Quita del texto cualquier palabra del contacto de prueba: el informe no lleva nombres (S9). */
export function redact(text: string, name: string | null): string {
  if (!name) return text;
  const words = [name, ...name.split(/[^\p{L}\p{N}]+/u)].filter((w) => w.length >= 3);
  return words.reduce((out, w) => out.split(w).join('<contacto>'), text);
}
