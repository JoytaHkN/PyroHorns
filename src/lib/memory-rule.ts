/**
 * Regla de memoria al cargar un modelo (M6, decidida el 2026-11-28, opción a): si el modelo no cabe en la RAM libre, la app
 * avisa y ofrece «Cargar de todos modos», cada vez (sin recordar la elección). Puro, sin el teléfono.
 * Medido el 2026-12-01: Nemotron Bolt (5,1–6,2 GB) llegó a 6,1 GB de proceso y Android cerró la app tres veces (a ≈ 5,7 GB).
 */
import { estimateRamGiB, fitsInMemory, type LocalModel } from '@/data/models';

export interface MemoryVerdict {
  fits: boolean;
  needGiB: number;
  freeGiB: number;
}

const KIB_PER_GIB = 1024 * 1024;
/** Parte de la RAM libre que puede ocupar el modelo (la misma regla que `fitsInMemory`). */
const MEMORY_SHARE = 0.8;

/**
 * ¿Cabe `model` con `ctx` tokens? `availKb` es la memoria disponible que informa Android (≤ 0: no se sabe, y entonces se
 * deja pasar). `releasedGiB` es la del modelo que se descargará antes de cargar este.
 */
export function memoryVerdict(model: LocalModel, ctx: number, availKb: number, releasedGiB = 0, vision = false): MemoryVerdict {
  const needGiB = estimateRamGiB(model, ctx, vision);
  if (!(availKb > 0)) return { fits: true, needGiB, freeGiB: -1 };
  const freeGiB = availKb / KIB_PER_GIB + Math.max(0, releasedGiB);
  return { fits: fitsInMemory(model, ctx, freeGiB, vision), needGiB, freeGiB };
}

const gb = (n: number) => n.toFixed(1).replace('.', ',');

/** El texto del aviso. */
export function memoryMessage(model: LocalModel, v: MemoryVerdict, vision = false): string {
  // Cabe si lo que necesita no pasa del 80 % de lo libre: se dice el mínimo libre que hace falta, para que no parezca una contradicción.
  const minFree = v.needGiB / MEMORY_SHARE;
  return (
    `${model.name} necesita unos ${gb(v.needGiB)} GB de memoria y, para cargarlo con seguridad, tiene que haber libre un 25 % más (unos ${gb(minFree)} GB). ` +
    `Ahora hay unos ${gb(v.freeGiB)} GB libres. ` +
    'Si lo cargas, Android puede cerrar PyroHorns y perderías lo que esté escribiéndose. ' +
    (vision
      ? 'Puedes cerrar otras apps y probar de nuevo, o elegir en Modelos → «Imágenes» uno más pequeño (Qwen3-VL 4B sin «Q6»).'
      : 'Puedes cerrar otras apps y probar de nuevo, o elegir un modelo más pequeño (LFM3 cabe).')
  );
}

/** Se lanza cuando la regla dice que no cabe y el usuario no quiso cargarlo. No es un fallo del motor. */
export class MemoryDeclined extends Error {
  override name = 'MemoryDeclined';
  /** `message` propio para otros motivos de no cargar (p. ej. un servidor de modelos encendido); el aviso y su tratamiento son los mismos. */
  constructor(model: LocalModel, v: MemoryVerdict, message?: string) {
    super(message ?? `No cargué ${model.name}: necesita unos ${gb(v.needGiB)} GB y hay unos ${gb(v.freeGiB)} GB libres. Elige un modelo más pequeño o cierra otras apps.`);
  }
}

/**
 * Dos modelos pesados no conviven en la RAM: si hay servidores de modelos (llama.cpp, Ollama) encendidos, cargar el del chat exige
 * apagarlos. Pregunta antes de apagar nada (`ask`); sin preguntar (carga anticipada) o si el usuario dice que no, no carga y no apaga.
 * Devuelve true si apagó los servidores (la memoria libre cambió y hay que volver a medirla).
 */
export async function applyServerRule(
  model: LocalModel,
  servers: string[],
  verdict: MemoryVerdict,
  ask: boolean,
  confirm: (title: string, message: string) => Promise<boolean>,
  stopServers: () => Promise<void>,
): Promise<boolean> {
  if (!servers.length) return false;
  const names = servers.join(' y ');
  if (ask && (await confirm('Hay un servidor de modelos encendido', `${names} tiene un modelo en memoria. Para cargar ${model.name} hay que apagarlo; lo que esté usando ese servidor se cortará.`))) {
    await stopServers();
    return true;
  }
  throw new MemoryDeclined(model, verdict, `No cargué ${model.name}: ${names} está encendido y dos modelos no caben a la vez. Apágalo en Explorar → Servidores de modelos o acepta apagarlo al cargar.`);
}

/** La regla completa, sin interfaz: `ask` pregunta al usuario con `confirm`; sin preguntar, no cargar lo que no cabe. */
export async function applyMemoryRule(
  model: LocalModel,
  ctx: number,
  availKb: number,
  releasedGiB: number,
  ask: boolean,
  confirm: (title: string, message: string) => Promise<boolean>,
  vision = false,
): Promise<MemoryVerdict> {
  const v = memoryVerdict(model, ctx, availKb, releasedGiB, vision);
  if (v.fits) return v;
  if (ask && (await confirm('Este modelo no cabe', memoryMessage(model, v, vision)))) return v;
  throw new MemoryDeclined(model, v);
}
