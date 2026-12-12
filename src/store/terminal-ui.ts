/** Lo que la terminal recuerda de su pantalla: el tamaño de la letra y dónde dejaste los botones flotantes. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistStorage } from './storage';

interface State {
  /** Tamaño de la letra en sp. */
  textSize: number;
  /** Cuánto se corrió el grupo de botones (Intro y tamaño) desde la esquina inferior derecha: x a la izquierda e y hacia arriba, en dp. */
  dx: number;
  dy: number;
  /** Mostrar el botón de Intro. */
  enter: boolean;
  set: (patch: Partial<Omit<State, 'set'>>) => void;
}

export const TEXT_MIN = 7;
export const TEXT_MAX = 20;

export const useTerminalUi = create<State>()(
  persist(
    (set) => ({
      // Más chica que la de antes (13): caben más filas con el teclado abierto.
      textSize: 10,
      dx: 0,
      dy: 0,
      enter: true,
      set: (patch) => set(patch),
    }),
    { name: 'pyrohorns-terminal-ui', storage: persistStorage, version: 1 },
  ),
);
