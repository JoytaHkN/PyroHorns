/**
 * «Busca en mis notas…», «¿qué apunté sobre…?», «muéstrame mis notas» (P30-1). Devuelve lo que se busca (sin tildes), «» para
 * listar las últimas, o null si la frase es otra cosa. Solo lee: no cambia nada (S19). Lógica sin el móvil.
 */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[¿?¡!.,;:]/g, ' ').replace(/\s+/g, ' ').trim();
const LEAD = '(?:(?:oye|hey|hola|por favor|y) )*(?:(?:me )?(?:puedes|podrias) )?';
const ABOUT = '(?:sobre|de|acerca de|del)';

const RULES: RegExp[] = [
  // «busca en mis notas el viaje», «busca en mis notas sobre Coyhaique», «busca en mis notas»
  new RegExp(`^${LEAD}(?:busca|buscame|buscar|encuentra)(?: algo)? en mis notas(?: (?:${ABOUT}|que (?:hablen|digan|mencionen)(?: ${ABOUT})?))?(?: (.+))?$`),
  // «qué apunté sobre el viaje», «qué anoté de la reunión», «qué tengo anotado sobre…»
  new RegExp(`^${LEAD}que (?:apunte|anote|escribi|guarde|tengo (?:anotado|apuntado|guardado)|tenia (?:anotado|apuntado)|habia (?:anotado|apuntado)) ${ABOUT} (.+)$`),
  // «tengo alguna nota sobre el pan», «qué notas tengo sobre el equipo»
  new RegExp(`^${LEAD}(?:tengo|hay) (?:alguna |algun |una )?notas? ${ABOUT} (.+)$`),
  new RegExp(`^${LEAD}(?:que|cuales) notas tengo ${ABOUT} (.+)$`),
];
// «muéstrame mis notas», «dime mis notas», «lista mis notas»
const LIST = new RegExp(`^${LEAD}(?:muestrame|dime|ensename|lista|listame|lee|leeme) (?:todas )?(?:mis|las) notas$`);

export function noteQuery(text: string): string | null {
  const t = fold(text);
  if (LIST.test(t)) return '';
  for (const rule of RULES) {
    const m = rule.exec(t);
    if (m) return (m[1] ?? '').replace(/^(?:el|la|los|las|un|una|unos|unas|lo)\s+/, '').trim();
  }
  return null;
}
