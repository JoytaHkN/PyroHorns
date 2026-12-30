/**
 * Avisos rápidos (pedido del 2026-12-30): confirmar algo hecho no abre una ventana con «Aceptar»; sale una franja que se va sola.
 * Solo estos títulos y solo sin botones: los errores, las preguntas y lo que pide elegir siguen en ventana.
 */
export const QUICK_NOTICE: ReadonlySet<string> = new Set([
  'Copiado',
  'Copiada',
  'Guardado',
  'Guardada',
  'Listo',
  'Exportado',
  'Copia guardada',
  'Mazo actualizado',
]);

/** Cuánto se queda a la vista: lo justo para leerlo (≈ 15 letras por segundo), entre 1,8 y 5 segundos. */
export function noticeMs(title: string, message?: string): number {
  const letters = title.length + (message?.length ?? 0);
  return Math.min(5000, Math.max(1800, 1200 + letters * 65));
}
