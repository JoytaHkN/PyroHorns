/**
 * P056 (estilo de la lección en las guías): la lógica de las guías de pasos, sin pantalla. Una guía es una lista numerada de pasos
 * (Mi PC: instalar, abrir, conectar, llave); el usuario marca los que ya hizo y la app muestra «Paso N de M», plegando los hechos.
 * Un inicio de sesión en curso también se muestra como pasos (preparar → abrir la página → pegar el código → listo).
 */

/** El paso que toca (1, 2, …): el primero sin marcar. Con todos marcados, null. Los opcionales no cuentan para «todo listo». */
export function pasoActual(hechos: readonly number[], total: number, opcionales: readonly number[] = []): number | null {
  for (let n = 1; n <= total; n++) if (!hechos.includes(n) && !opcionales.includes(n)) return n;
  return null;
}

/** «Paso 2 de 4», «✓ Todo listo» o «Sin empezar». */
export function textoAvance(hechos: readonly number[], total: number, opcionales: readonly number[] = []): string {
  const actual = pasoActual(hechos, total, opcionales);
  if (actual === null) return '✓ Todo listo';
  return `Paso ${actual} de ${total}`;
}

/** Marca o desmarca un paso (sin repetidos, en orden y solo dentro de la guía). */
export function alternarPaso(hechos: readonly number[], n: number, total: number): number[] {
  if (n < 1 || n > total || !Number.isInteger(n)) return [...hechos];
  const set = new Set(hechos.filter((h) => h >= 1 && h <= total));
  if (set.has(n)) set.delete(n);
  else set.add(n);
  return [...set].sort((a, b) => a - b);
}

export type EstadoPaso = 'hecho' | 'actual' | 'pendiente';
export interface PasoEnCurso {
  titulo: string;
  estado: EstadoPaso;
}

/**
 * Los pasos de un inicio de sesión en curso, según lo que ya mostró el programa: una página (url), un código para escribir en ella
 * (code) o la espera del código que da la página (needsCode). Sirve para Claude, Codex, GitHub y Antigravity.
 */
export function pasosDeInicio(info: { url?: string | undefined; code?: string | undefined; needsCode?: boolean | undefined }): PasoEnCurso[] {
  const listo = !!(info.url || info.code);
  const pagina = info.code ? 'Abrir la página y escribir el código' : 'Abrir la página y entrar con tu cuenta';
  const pasos: PasoEnCurso[] = [
    { titulo: 'Preparar el inicio de sesión', estado: listo ? 'hecho' : 'actual' },
    { titulo: pagina, estado: !listo ? 'pendiente' : info.needsCode ? 'hecho' : 'actual' },
  ];
  if (info.needsCode) pasos.push({ titulo: 'Pegar aquí el código que te dio la página', estado: 'actual' });
  pasos.push({ titulo: 'Listo: la cuenta queda conectada', estado: 'pendiente' });
  return pasos;
}
