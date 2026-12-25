import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

/**
 * Sondeo periódico que solo corre con la app a la vista: en segundo plano se detiene y, al volver, se ejecuta una vez enseguida.
 * `fn` puede cambiar entre renders sin reiniciar el temporizador.
 */
export function useActivePoll(fn: () => void, ms: number, enabled = true): void {
  const latest = useRef(fn);
  latest.current = fn;
  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setInterval> | null = null;
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };
    const start = () => {
      if (timer) return;
      timer = setInterval(() => latest.current(), ms);
    };
    if (AppState.currentState === 'active') start();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        latest.current();
        start();
      } else stop();
    });
    return () => {
      stop();
      sub.remove();
    };
  }, [ms, enabled]);
}
