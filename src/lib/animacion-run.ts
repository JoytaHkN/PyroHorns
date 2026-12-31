/**
 * P068, etapa 2: lo que corre en Debian para las habilidades de animación (la parte pura está en `animacion.ts`).
 * - `dibujarDiagrama`: seecode, sin modelo; queda en caché por su contenido (una vez dibujado, se lee del teléfono sin tocar Debian).
 * - `crearAnimacion`: un agente de «Estudia con…» (OpenCode y luego Claude Code; el modelo del teléfono no sirve) con la habilidad.
 */
import { linuxRun, linuxState } from '@pyrohorns/llama/src/terminal';
import { File } from 'expo-file-system';
import { CATALOG, installScript } from '@/data/skill-catalog';
import { CARPETA_ANIMACIONES, leerHtml, ordenAgente, rutaDiagrama, scriptAnimacion, scriptDiagrama, slug, textoPedido, type PedidoAnimacion, type SpecSeecode } from './animacion';
import { hostPath } from './attachments';
import { esAgente } from './estudio-modelo';
import { conEstudio } from './estudio-run';
import { runJob } from './linux-job';
import { base64 } from './local-agents';
import { diag } from './diag-log';

/** La ruta de Debian vista desde el teléfono (para leer la página con expo-file-system). */
export const enTelefono = (ruta: string): string => `file://${hostPath(ruta, linuxState('debian').workspace)}`;

export function existe(ruta: string): boolean {
  try {
    return new File(enTelefono(ruta)).exists;
  } catch {
    return false;
  }
}

/** El texto de la página (null si no se puede leer). */
export async function leerPagina(ruta: string): Promise<string | null> {
  try {
    return await new File(enTelefono(ruta)).text();
  } catch {
    return null;
  }
}

const enCurso = new Map<string, Promise<string | null>>();
/** seecode no está: no se vuelve a preguntar a Debian en cada diagrama hasta reabrir la app. */
let sinSeecode = false;

/** Dibuja el diagrama con seecode y devuelve la ruta (en Debian) de su página, o null si no se puede (se queda el dibujo propio). */
export function dibujarDiagrama(spec: SpecSeecode): Promise<string | null> {
  const ruta = rutaDiagrama(spec);
  if (existe(ruta)) return Promise.resolve(ruta);
  if (sinSeecode || !linuxState('debian').installed) return Promise.resolve(null);
  const ya = enCurso.get(ruta);
  if (ya) return ya;
  const p = (async () => {
    try {
      const salida = String(await linuxRun(scriptDiagrama(spec, base64(JSON.stringify(spec))), false, 90));
      if (salida.includes('@@SIN_SEECODE')) sinSeecode = true;
      return leerHtml(salida);
    } catch {
      return null;
    } finally {
      enCurso.delete(ruta);
    }
  })();
  enCurso.set(ruta, p);
  return p;
}

/** Vuelve a mirar si seecode está (tras instalar la categoría). */
export const olvidarSinSeecode = (): void => {
  sinSeecode = false;
};

const instalarCategoria = (): string => {
  const cat = CATALOG.find((c) => c.skills.some((k) => k.name === 'seecode'));
  return cat ? installScript(cat.skills) : 'false';
};

export interface Animacion {
  /** Ruta (en Debian) de la página. */
  html: string;
  agente: string;
}

/**
 * Pide la página a los agentes de la cadena de «Estudia con…» de `nombre` (el cuaderno, o «Aprender»), en orden y con relevo; el
 * modelo del chat se salta porque no puede usar habilidades. `carpeta` fija una carpeta (los simuladores de las lecciones se guardan).
 */
export async function crearAnimacion(
  nombre: string,
  p: PedidoAnimacion,
  o: { carpeta?: string; ruta?: string; signal?: AbortSignal; onTurno?: (agente: string) => void; onLinea?: (linea: string) => void } = {},
): Promise<Animacion> {
  if (!linuxState('debian').installed) throw new Error('Hace falta Debian (Perfil → Linux) con OpenCode o Claude Code.');
  const carpeta = o.carpeta ?? `${CARPETA_ANIMACIONES}/${slug(p.tema)}-${Date.now().toString(36)}`;
  const pedido = textoPedido(p);
  const fuentes64 = p.fuentes ? base64(p.fuentes) : undefined;
  let probados = 0;
  const { valor } = await conEstudio(
    nombre,
    async (t) => {
      const orden = t.modelId && esAgente(t.modelId) ? ordenAgente(t.modelId, pedido) : null;
      if (!orden) return null;
      probados++;
      o.onTurno?.(t.etiqueta);
      let cancelar: (() => void) | null = null;
      const alCortar = () => cancelar?.();
      o.signal?.addEventListener('abort', alCortar);
      try {
        const script = scriptAnimacion({ carpeta, orden, instalar: instalarCategoria(), ...(fuentes64 ? { fuentes64 } : {}) });
        const { code, output } = await runJob(script, false, `Animación con ${t.etiqueta}…`, o.onLinea, (c) => (cancelar = c), {
          route: o.ruta ?? '/cuadernos',
          describe: (l) => (l.startsWith('@@') ? null : { percent: null, detail: l.slice(0, 100) }),
        });
        if (o.signal?.aborted) throw Object.assign(new Error('Cancelado'), { name: 'AbortError' });
        if (output.includes('@@SIN_HABILIDAD')) throw new Error('No se pudieron instalar las habilidades de animación (¿hay internet?).');
        const html = leerHtml(output);
        if (html) {
          olvidarSinSeecode();
          return { html, agente: t.etiqueta };
        }
        const ultima = output.split('\n').filter((l) => l.trim() && !l.startsWith('@@')).pop() ?? '';
        throw new Error(`${t.etiqueta} no dejó la página${code ? ` (código ${code})` : ''}${ultima ? `: ${ultima.slice(0, 160)}` : '.'}`);
      } finally {
        o.signal?.removeEventListener('abort', alCortar);
      }
    },
    { ...(o.signal ? { signal: o.signal } : {}) },
  ).catch((e: unknown) => {
    if (!probados) throw new Error('Para esto hace falta OpenCode o Claude Code instalado (Perfil → Inicio de sesión). Elígelo en «Estudia con…».');
    throw e;
  });
  diag('animacion', 'lista', { agente: valor.agente });
  return valor;
}
