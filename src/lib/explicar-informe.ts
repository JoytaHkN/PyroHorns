/**
 * P071 (parte 2, función «explicar-diagnostico»): explicar el informe de Diagnóstico con un agente (el modelo de Go de la actividad
 * «depuración», o Claude si el usuario lo eligió). Parte pura: saber si el informe lleva textos del usuario, recortarlo sin perder lo
 * importante y el pedido que recibe el agente. La explicación sale en español, en palabras sencillas, con tres apartados (decisión del
 * usuario del 2026-12-31): «En pocas palabras», «Posibles problemas» y «Qué puedes hacer». La orquestación, en `explicar-informe-run.ts`.
 */

/** Carpeta enlazada Android↔Debian donde se deja el informe y el agente escribe `explicacion.md`. */
export const CARPETA_EXPLICAR = '/workspace/explicar-informe';

/** Letras del informe que lee el agente (cabe de sobra en el contexto de los modelos de Go y de Claude). */
export const TOPE_INFORME = 120_000;
/** Las secciones más cortas que esto van enteras: equipo, ajustes, permisos, cierres… dicen más por letra que los registros. */
const SECCION_CORTA = 6000;

const MARCA_TEXTOS = '== Textos (interruptor «Incluir textos») ==';

/** ¿El informe trae la sección con lo dictado, los mensajes y las respuestas? Solo existe si «Incluir textos» estuvo activado. */
export function informeLlevaTextos(informe: string): boolean {
  return informe.split('\n').some((l) => l.trim() === MARCA_TEXTOS);
}

interface Seccion {
  titulo: string;
  cuerpo: string;
}

/** El informe en su cabecera (primera línea y avisos) y sus secciones «== Título ==». */
function seccionesDe(informe: string): { cabecera: string; secciones: Seccion[] } {
  const lineas = informe.split('\n');
  const primero = lineas.findIndex((l) => /^== .+ ==$/.test(l.trim()));
  if (primero < 0) return { cabecera: informe, secciones: [] };
  const secciones: Seccion[] = [];
  let actual: Seccion | null = null;
  for (const l of lineas.slice(primero)) {
    if (/^== .+ ==$/.test(l.trim())) {
      actual = { titulo: l.trim(), cuerpo: '' };
      secciones.push(actual);
    } else if (actual) actual.cuerpo += `${l}\n`;
  }
  return { cabecera: lineas.slice(0, primero).join('\n').trim(), secciones };
}

export interface InformeRecortado {
  texto: string;
  /** Letras que se quitaron (0 si el informe cabía entero). */
  recortado: number;
}

/**
 * Si el informe no cabe en `tope`, conserva enteras las secciones cortas y reparte el resto entre las largas: de cada registro deja
 * el principio (donde está el rastro de un cierre) y el final (lo más reciente), con una nota en medio.
 */
export function recortarInforme(informe: string, tope = TOPE_INFORME): InformeRecortado {
  const limpio = informe.trim();
  if (limpio.length <= tope) return { texto: limpio, recortado: 0 };
  const { cabecera, secciones } = seccionesDe(limpio);
  const tamano = (s: Seccion) => s.titulo.length + s.cuerpo.length + 2;
  const cortas = secciones.filter((s) => tamano(s) <= SECCION_CORTA);
  const largas = secciones.filter((s) => tamano(s) > SECCION_CORTA);
  const base = cabecera.length + cortas.reduce((n, s) => n + tamano(s), 0) + 80;
  const cuota = Math.max(1500, Math.floor((tope - base) / Math.max(1, largas.length)));
  const nota = (n: number) => `\n… (se omiten ${n.toLocaleString('es-CL')} letras de este registro para que quepa; no se perdieron otras secciones) …\n`;
  const recortada = new Map<Seccion, string>();
  for (const s of largas) {
    const cuerpo = s.cuerpo;
    // Lo que esta sección puede ocupar menos su título y la nota; el resto se omite del centro.
    const cabe = cuota - s.titulo.length - 2 - nota(0).length;
    const fuera = cuerpo.length - cabe;
    if (fuera <= 0) continue;
    const cabeza = cuerpo.slice(0, Math.ceil((cabe * 3) / 5));
    const cola = cuerpo.slice(cuerpo.length - Math.floor((cabe * 2) / 5));
    recortada.set(s, `${cabeza}${nota(fuera)}${cola}`);
  }
  const texto = [cabecera, ...secciones.map((s) => `${s.titulo}\n${recortada.get(s) ?? s.cuerpo}`.trimEnd())]
    .filter(Boolean)
    .join('\n\n');
  // Red de seguridad: si aun así se pasa, se recorta por el final (las secciones de textos van al final y son las más sensibles).
  const final = texto.length > tope ? `${texto.slice(0, tope)}\n\n… (informe cortado aquí para que quepa en el modelo) …` : texto;
  return { texto: final, recortado: limpio.length - final.length };
}

/**
 * Lo que se le pide al agente. Los tres apartados y el tono son la decisión del usuario: pocas palabras, posibles problemas y qué
 * puede hacer. Los textos del usuario solo sirven para entender el fallo y no se repiten.
 */
export function textoPedidoExplicar(): string {
  return [
    'Lee el archivo «informe.txt» de ESTA carpeta: es el informe de diagnóstico de PyroHorns (una app de Android con un motor de IA) tal como lo generó el teléfono. Explícaselo en español a quien usa la app, que lo lee desde el móvil y no tiene por qué saber de programación.',
    'Escribe la explicación en un archivo «explicacion.md» de ESTA carpeta, en Markdown, con exactamente estas tres secciones y nada antes ni después:',
    '## En pocas palabras\n(de 2 a 4 frases cortas: qué le pasa al teléfono o a la app según el informe; si no se ve nada grave, dilo con claridad)',
    '## Posibles problemas\n(de 2 a 5 viñetas, de lo más grave a lo menos: qué se vio en el informe y por qué importa. Si no hay ninguno, escribe «No se ve ningún problema en este informe.» y nada más en esta sección. No inventes causas que el informe no respalde: si algo es una sospecha, dilo con «puede que…»)',
    '## Qué puedes hacer\n(de 2 a 5 viñetas, concretas y en palabras sencillas: qué probar, qué ajustar o qué conviene contar al soporte. Si no hay nada que hacer, una sola viñeta que lo diga)',
    'Reglas: explícalo con tus palabras, sin copiar trazas largas, rutas ni nombres de archivo técnicos que no ayuden a decidir; no inventes números ni causas. Si el informe trae una sección «Textos (interruptor «Incluir textos»)», ahí hay lo que dictó y escribió la persona que usa la app: úsala solo para entender el fallo y no la repitas ni la cites. Si el informe avisa que se omitieron letras de un registro, tenlo en cuenta y dilo solo si limita la explicación.',
    'Responde dejando el archivo; tu última línea puede ser un resumen de una frase.',
  ].join('\n\n');
}

/** Comilla simple segura para bash (igual criterio que el resto de guiones). */
const q = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`;

/** Guion en Debian: entra a la carpeta, corre el agente (tope de 10 min) y avisa si dejó `explicacion.md`. */
export function scriptExplicar(o: { carpeta: string; orden: string }): string {
  return [
    `mkdir -p ${q(o.carpeta)} && cd ${q(o.carpeta)} || exit 5`,
    'rm -f explicacion.md',
    `timeout 600 ${o.orden} 2>&1 | tail -n 20`,
    'if [ -s explicacion.md ]; then echo "@@EXPL_OK:$(pwd)/explicacion.md"; else echo "@@EXPL_SIN"; fi',
  ].join('\n');
}

/** Limpia la explicación: quita una valla de código envolvente y espacios. */
export function limpiarExplicacion(crudo: string | null | undefined): string {
  let t = (crudo ?? '').trim();
  const valla = t.match(/^```[a-z]*\n([\s\S]*?)\n```$/i);
  if (valla) t = valla[1]!.trim();
  return t;
}

/** Los tres apartados que pide la app, en orden; `faltan` los que no vienen en una explicación. */
export const APARTADOS = ['En pocas palabras', 'Posibles problemas', 'Qué puedes hacer'] as const;

export function apartadosQueFaltan(markdown: string): string[] {
  const titulos = markdown.split('\n').filter((l) => /^#{1,3}\s/.test(l)).map((l) => l.replace(/^#{1,3}\s*/, '').trim().toLowerCase());
  return APARTADOS.filter((a) => !titulos.some((t) => t.startsWith(a.toLowerCase())));
}
