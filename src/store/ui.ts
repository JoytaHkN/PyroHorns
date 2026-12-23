/**
 * Estado de interfaz compartido (no se guarda): el historial de conversaciones del chat general.
 * Lo abren la cabecera del Chat, la pestaña Chat (tocarla estando en Chat o mantenerla pulsada) y «Historial» en la
 * barra de abajo de las demás pantallas; lo dibuja `Screen`. Se recuerda en qué ruta se abrió para que, con varias
 * pantallas montadas en la pila, solo la que está a la vista muestre la hoja.
 * Solo conversaciones del chat general: las del Taller viven en `store/taller-conversaciones` y no se mezclan.
 */
import { create } from 'zustand';

interface UiState {
  /** Ruta de la pantalla que tiene abierto el historial; null si está cerrado. */
  historyAt: string | null;
  openHistory: (at: string) => void;
  closeHistory: () => void;
}

export const useUi = create<UiState>()((set) => ({
  historyAt: null,
  openHistory: (at) => set({ historyAt: at }),
  closeHistory: () => set({ historyAt: null }),
}));

/** Puro: ¿la pantalla de esta ruta debe mostrar el historial? */
export const historyShownAt = (historyAt: string | null, pathname: string): boolean => historyAt !== null && historyAt === pathname;
