import { useEffect, useState } from 'react';
import { useActivePoll } from './use-active-poll';

/** Segundos transcurridos mientras `active` es cierto; vuelve a cero al apagarse. Con la app en segundo plano no gasta ciclos. */
export function useSeconds(active: boolean): number {
  const [seconds, setSeconds] = useState(0);
  const [started, setStarted] = useState(0);
  useEffect(() => {
    if (!active) {
      setStarted(0);
      setSeconds(0);
      return;
    }
    setStarted(Date.now());
  }, [active]);
  useActivePoll(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000, active && started > 0);
  return seconds;
}
