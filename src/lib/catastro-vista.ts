/**
 * P071 (parte 2): resume el catastro (store `catastro`) para «Uso»: por función, cuántos usos y US$ y con qué modelos; y el total por
 * clase de modelo (Go de pago, gratis, Claude). Puro, para poder probarlo. El nombre bonito de cada función vive aquí.
 */
import type { ClaseModelo, UsoCatastro } from '@/store/catastro';
import type { Funcion } from './smo/reparto';

export const NOMBRE_FUNCION: Record<Funcion, string> = {
  estudio: 'Cuadernos y Estudio',
  'ubicar-foto': 'Ubicar foto',
  titulo: 'Títulos de chat',
  'resumen-doc': 'Resúmenes de documentos',
  'describir-foto': 'Describir la foto',
  'explicar-diagnostico': 'Explicar el informe',
};

export const NOMBRE_CLASE: Record<ClaseModelo, string> = { go: 'OpenCode Go', gratis: 'Gratis', claude: 'Claude' };

type Entrada = UsoCatastro & { clase: ClaseModelo; modelId: string };

export interface FilaModelo {
  clase: ClaseModelo;
  modelId: string;
  usos: number;
  usd: number;
}
export interface FilaCatastro {
  funcion: Funcion;
  nombre: string;
  usos: number;
  usd: number;
  letrasIn: number;
  letrasOut: number;
  modelos: FilaModelo[];
}

export interface ResumenCatastro {
  filas: FilaCatastro[];
  porClase: { clase: ClaseModelo; usos: number; usd: number }[];
  totalUsd: number;
  totalUsos: number;
}

export function resumenCatastro(registro: Record<string, Record<string, Entrada>>): ResumenCatastro {
  const filas: FilaCatastro[] = [];
  const clase: Record<ClaseModelo, { usos: number; usd: number }> = { go: { usos: 0, usd: 0 }, gratis: { usos: 0, usd: 0 }, claude: { usos: 0, usd: 0 } };
  for (const [funcion, porModelo] of Object.entries(registro)) {
    const modelos = Object.values(porModelo).sort((a, b) => b.usos - a.usos);
    if (!modelos.length) continue;
    let usos = 0;
    let usd = 0;
    let letrasIn = 0;
    let letrasOut = 0;
    for (const m of modelos) {
      usos += m.usos;
      usd += m.usd;
      letrasIn += m.letrasIn;
      letrasOut += m.letrasOut;
      clase[m.clase].usos += m.usos;
      clase[m.clase].usd += m.usd;
    }
    filas.push({
      funcion: funcion as Funcion,
      nombre: NOMBRE_FUNCION[funcion as Funcion] ?? funcion,
      usos,
      usd,
      letrasIn,
      letrasOut,
      modelos: modelos.map((m) => ({ clase: m.clase, modelId: m.modelId, usos: m.usos, usd: m.usd })),
    });
  }
  filas.sort((a, b) => b.usos - a.usos);
  const porClase = (['go', 'claude', 'gratis'] as ClaseModelo[]).map((c) => ({ clase: c, ...clase[c] })).filter((c) => c.usos > 0);
  return { filas, porClase, totalUsd: porClase.reduce((n, c) => n + c.usd, 0), totalUsos: filas.reduce((n, f) => n + f.usos, 0) };
}
