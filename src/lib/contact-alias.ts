/**
 * Alias de contactos («mamá» está guardada como «Ma»): se enseña con una frase y se usa al llamar. Visto en el móvil: se le dijo
 * y el modelo contestó que no tenía acceso a los contactos. Puro; se guarda con lo aprendido (tabla cifrada) como `contacto:mama`.
 */
import type { LearnedPhrase } from '@/types/chat';

const PREFIX = 'contacto:';
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
const bare = (s: string) => s.trim().replace(/^(?:mi|a mi|a)\s+/i, '').replace(/[.!?,]+$/u, '').trim();

const RELATION = String.raw`(?:mam[aá]|pap[aá]|mami|papi|(?:mi\s+)?(?:herman[oa]|abuel[oa]|t[ií][oa]|prim[oa]|pareja|polol[oa]|espos[oa]|jef[ea]|hij[oa]))`;
const NAME = String.raw`([\p{L}\p{N}][\p{L}\p{N} ]{0,40}?)`;
const PATTERNS = [
  // «cuando diga mamá, llama a Ma»
  new RegExp(String.raw`^cuando (?:te )?diga ${NAME},? (?:llama a|es) ${NAME}[.!]*$`, 'iu'),
  // «mamá la tengo guardada como Ma», «a mi jefe lo tengo agendado como Don Luis»
  new RegExp(String.raw`^(?:a )?${NAME},? (?:la|lo) tengo (?:guardad|agendad|anotad|registrad)[oa] como ${NAME}[.!]*$`, 'iu'),
  // «el contacto de mamá es Ma», «te digo que el contacto de mamá es igual al contacto que se llama Ma»
  new RegExp(String.raw`^(?:te digo que )?el contacto de ${NAME} es (?:igual (?:a|al) )?(?:el )?(?:contacto )?(?:que se llama )?${NAME}[.!]*$`, 'iu'),
  // «mamá es igual a Ma» (solo con parentescos: «2 es igual a dos» no es un contacto)
  new RegExp(String.raw`^(${RELATION}) es (?:igual a|el contacto) ${NAME}[.!]*$`, 'iu'),
];

/** La frase enseña un alias: cómo lo dice y cómo está guardado; null si no. */
export function teachesAlias(text: string): { said: string; saved: string } | null {
  for (const re of PATTERNS) {
    const m = text.trim().match(re);
    if (!m) continue;
    const said = bare(m[1]!);
    const saved = bare(m[2]!);
    if (said && saved && fold(said) !== fold(saved) && said.split(' ').length <= 3 && saved.split(' ').length <= 5) return { said, saved };
  }
  return null;
}

export const isAlias = (l: LearnedPhrase) => l.heard.startsWith(PREFIX);
export const aliasKey = (said: string) => PREFIX + fold(bare(said));
export const aliasSaid = (l: LearnedPhrase) => l.heard.slice(PREFIX.length);

/** El nombre guardado para lo que se dijo («mi mamá» → «Ma»), o el mismo nombre. */
export const resolveAlias = (name: string, learned: LearnedPhrase[]) => learned.find((l) => l.heard === aliasKey(name))?.meant ?? name;
