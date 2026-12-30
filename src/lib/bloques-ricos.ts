/**
 * Bloques de presentación que los modelos escriben y la app dibuja como tarjetas (P029, 2026-12-30: la guía de estilos de
 * presentación de ChatGPT, «adaptativo inteligente»: el formato se elige por su utilidad, no por su apariencia).
 *
 * - ```tarjetas: lugares, productos u opciones con sus datos y botones (Llamar, Cómo llegar, Abrir).
 * - ```comparar: tabla de alternativas con la recomendada destacada y la conclusión.
 * - ```lista: pasos o comprobaciones con casillas para marcar y el avance.
 * - ```detalles: una sección plegada para lo que no hace falta ver de entrada.
 *
 * Puro (sin React) para probarlo en node. Si un bloque no se puede leer, el chat lo muestra como código, igual que antes.
 */

import { FORMATOS_VISUALES, LENGUAJES_VISUALES, leerCoordenadas } from './bloques-visuales';

export type Presentacion = 'adaptativo' | 'sencillo' | 'visual';

export const LENGUAJES_RICOS = new Set(['tarjetas', 'comparar', 'lista', 'detalles', ...LENGUAJES_VISUALES]);

const MAX_TARJETAS = 12;
const MAX_CAMPOS = 8;
const MAX_CASILLAS = 40;

const limpio = (s: string) => s.replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim();
const lineas = (texto: string) => texto.split('\n').map((l) => l.replace(/\s+$/, '')).filter((l) => l.trim());

/* ---------- Tarjetas ---------- */

export interface Tarjeta {
  titulo: string;
  /** «Abierta», «De turno», «Recomendado»…: sale como etiqueta. */
  estado?: string;
  campos: { clave: string; valor: string }[];
  notas: string[];
  telefono?: string;
  direccion?: string;
  web?: string;
  /** «coordenadas: lat, lon»: la app dibuja el mapa (etapa 3). */
  coordenadas?: { lat: number; lon: number };
}

const CLAVES_ESTADO = /^(estado|state|status|etiqueta)$/i;
const CLAVES_TELEFONO = /^(tel[eé]fono|tel|fono|phone|celular|whatsapp)$/i;
const CLAVES_DIRECCION = /^(direcci[oó]n|address|ubicaci[oó]n|lugar)$/i;
const CLAVES_WEB = /^(web|sitio|p[aá]gina|url|enlace|link)$/i;
const CLAVES_COORD = /^(coordenadas|coords|gps|lat(itud)?\s*,\s*lon(gitud)?)$/i;
const CAMPO = /^\s*[-*•]?\s*\**([^:*]{1,30}?)\**\s*:\s*(.+)$/;
const TITULO = /^\s*(?:#{1,4}\s+|\d{1,2}[.)]\s+)?\*\*(.+?)\*\*\s*$|^\s*#{1,4}\s+(.+)$/;
const NOTA = /^\s*[-*•]\s+(.+)$/;

/** Lee un bloque ```tarjetas: cada tarjeta empieza con un título («## Nombre» o «**Nombre**») y sigue con «clave: valor» y notas («- …»). */
export function leerTarjetas(texto: string): Tarjeta[] | null {
  const out: Tarjeta[] = [];
  let actual: Tarjeta | null = null;
  for (const linea of lineas(texto)) {
    const t = TITULO.exec(linea);
    if (t) {
      const titulo = limpio(t[1] ?? t[2] ?? '');
      if (!titulo) continue;
      actual = { titulo, campos: [], notas: [] };
      out.push(actual);
      continue;
    }
    const c = CAMPO.exec(linea);
    if (c && actual) {
      const clave = limpio(c[1]!);
      const valor = limpio(c[2]!);
      if (!valor) continue;
      if (CLAVES_ESTADO.test(clave)) actual.estado = valor;
      else if (CLAVES_TELEFONO.test(clave) && telefonoMarcable(valor)) actual.telefono = valor;
      else if (CLAVES_DIRECCION.test(clave)) actual.direccion = valor;
      else if (CLAVES_WEB.test(clave) && /^https?:\/\/\S+$/i.test(valor)) actual.web = valor;
      else if (CLAVES_COORD.test(clave) && leerCoordenadas(valor)) actual.coordenadas = leerCoordenadas(valor)!;
      else if (actual.campos.length < MAX_CAMPOS) actual.campos.push({ clave, valor });
      continue;
    }
    const n = NOTA.exec(linea);
    if (n && actual) {
      actual.notas.push(limpio(n[1]!));
      continue;
    }
    // Una línea suelta antes de cualquier título también abre una tarjeta (modelos que no ponen «##»).
    if (!actual) {
      actual = { titulo: limpio(linea), campos: [], notas: [] };
      out.push(actual);
    } else actual.notas.push(limpio(linea));
  }
  const validas = out.filter((t) => t.titulo).slice(0, MAX_TARJETAS);
  return validas.length ? validas : null;
}

/** Un teléfono con al menos 6 dígitos (y solo dígitos, espacios, guiones, paréntesis y «+»). */
export function telefonoMarcable(valor: string): boolean {
  return /^[+\d(][\d\s().-]{4,24}$/.test(valor.trim()) && valor.replace(/\D/g, '').length >= 6;
}

export const enlaceLlamar = (telefono: string): string => `tel:${telefono.trim().startsWith('+') ? '+' : ''}${telefono.replace(/\D/g, '')}`;

export const enlaceComoLlegar = (direccion: string): string =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(direccion.trim())}`;

/* ---------- Comparar ---------- */

export interface Comparacion {
  /** La primera fila es la cabecera. */
  filas: string[][];
  /** Columna de la alternativa recomendada (1 en adelante), o -1. */
  recomendada: number;
  conclusion?: string;
}

const celdas = (linea: string) =>
  linea
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => limpio(c));

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** `y` aparece en `x` como palabras enteras («Proveedor B» en «el Proveedor B, por precio»; la «a» de «ninguna», no). */
const contienePalabra = (x: string, y: string) => new RegExp(`(^|[^\\p{L}\\p{N}])${escapar(y.trim())}($|[^\\p{L}\\p{N}])`, 'iu').test(x);

/** Lee un bloque ```comparar: una tabla Markdown y, debajo, «recomendada: …» y «conclusión: …». */
export function leerComparar(texto: string): Comparacion | null {
  const filas: string[][] = [];
  let recomendadaTexto = '';
  let conclusion = '';
  for (const linea of lineas(texto)) {
    if (linea.trim().startsWith('|')) {
      if (/^\s*\|?\s*:?-{2,}/.test(linea)) continue;
      filas.push(celdas(linea));
      continue;
    }
    const c = CAMPO.exec(linea);
    const clave = c ? limpio(c[1]!).toLowerCase() : '';
    if (c && /^(recomendad[ao]|recomiendo|mejor opci[oó]n)$/.test(clave)) recomendadaTexto = limpio(c[2]!);
    else if (c && /^(conclusi[oó]n|resumen|veredicto)$/.test(clave)) conclusion = limpio(c[2]!);
    else if (conclusion) conclusion = `${conclusion} ${limpio(linea)}`;
  }
  if (filas.length < 2) return null;
  const ancho = Math.max(...filas.map((f) => f.length));
  if (ancho < 2) return null;
  const parejas = filas.map((f) => Array.from({ length: ancho }, (_, i) => f[i] ?? ''));
  const cabecera = parejas[0]!;
  const r = recomendadaTexto.toLowerCase();
  const recomendada = r ? cabecera.findIndex((c, i) => i > 0 && !!c && (contienePalabra(r, c) || contienePalabra(c, r))) : -1;
  return { filas: parejas, recomendada, ...(conclusion ? { conclusion } : {}) };
}

/* ---------- Lista para marcar ---------- */

export interface Casilla {
  texto: string;
  hecha: boolean;
}

const CASILLA = /^\s*(?:[-*•]|\d{1,2}[.)])?\s*\[([ xX✓]?)\]\s*(.+)$/;
const PUNTO = /^\s*(?:[-*•]|\d{1,2}[.)])\s+(.+)$/;

/** Lee un bloque ```lista: «- [ ] …» por hacer, «- [x] …» hecha; una línea «- …» cuenta como por hacer. */
export function leerLista(texto: string): Casilla[] | null {
  const out: Casilla[] = [];
  for (const linea of lineas(texto)) {
    const c = CASILLA.exec(linea);
    const p = c ? null : PUNTO.exec(linea);
    const t = limpio(c ? c[2]! : p ? p[1]! : linea);
    if (!t) continue;
    out.push({ texto: t, hecha: !!c && c[1]!.trim() !== '' });
    if (out.length >= MAX_CASILLAS) break;
  }
  return out.length ? out : null;
}

export const avanceLista = (marcadas: readonly boolean[]): string => `${marcadas.filter(Boolean).length} de ${marcadas.length}`;

/* ---------- Detalles plegados ---------- */

/** Lee un bloque ```detalles: la primera línea es el título y lo demás, el contenido (Markdown). */
export function leerDetalles(texto: string): { titulo: string; cuerpo: string } | null {
  const todas = texto.split('\n');
  const i = todas.findIndex((l) => l.trim());
  if (i < 0) return null;
  const titulo = limpio(todas[i]!.replace(/^\s*#{1,4}\s*/, ''));
  const cuerpo = todas.slice(i + 1).join('\n').trim();
  return titulo && cuerpo ? { titulo, cuerpo } : null;
}

/* ---------- Lo que se les pide a los modelos ---------- */

export const FORMATOS_RICOS =
  ' Formatos que la app dibuja (úsalos solo cuando aporten): ' +
  '```tarjetas``` para lugares, productos u opciones con datos (cada una con «## Nombre» y debajo «estado: …», «dirección: …», «teléfono: …», «web: …» u otros «clave: valor»; nunca inventes datos); ' +
  '```comparar``` para comparar alternativas (una tabla Markdown con una columna por alternativa y, debajo, «recomendada: …» y «conclusión: …»); ' +
  '```lista``` para pasos o comprobaciones que el usuario irá marcando («- [ ] …»); ' +
  '```detalles``` para lo largo y opcional (primera línea, el título; debajo, el contenido); ' +
  FORMATOS_VISUALES;

const GUIA: Record<Presentacion, string> = {
  adaptativo:
    ' Elige el formato por su utilidad: un dato puntual, en una o dos líneas; pasos, en lista numerada; alternativas, en tabla o ```comparar```; ' +
    'lugares u opciones con datos, en ```tarjetas```; relaciones o procesos, en un esquema corto. No repitas lo mismo en dos formatos y en el móvil usa tablas de pocas columnas.' +
    FORMATOS_RICOS,
  sencillo: ' Responde con texto, listas y tablas simples; no uses tarjetas ni otros bloques especiales.',
  visual:
    ' Prefiere lo visual cuando ayude a entender: ```tarjetas``` para opciones con datos, ```comparar``` para alternativas, ```lista``` para pasos, ```grafico``` para cifras, ```diagrama``` para procesos, ```linea-tiempo``` para fechas y ```detalles``` para lo largo; un párrafo corto de contexto antes de cada bloque, sin saturar.' +
    FORMATOS_RICOS,
};

/** La guía de presentación según «Estilo de respuesta» (Mi perfil → Preferencias). Solo para modelos de la nube y del Taller. */
export const guiaPresentacion = (p: Presentacion = 'adaptativo'): string => GUIA[p] ?? GUIA.adaptativo;
