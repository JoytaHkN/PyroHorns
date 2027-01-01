import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Intro } from '@/components/intro';
import { Screen } from '@/components/screen';
import { APP_BUILD } from '@/lib/app-build';
import { useIncoming } from '@/store/incoming';
import { useSettings } from '@/store/settings';

/**
 * Inicio (P91): la intro es la pantalla de entrada (antes había una de «Continuar» y después la intro: dos arranques).
 * Completa solo la primera vez; después, rápida (también tras actualizar). Al terminar pasa sola al chat.
 */
export default function Hero() {
  // Se decide con los ajustes ya leídos del almacenamiento (si no, siempre parecería la primera vez).
  const [full, setFull] = useState<boolean | null>(null);
  useEffect(() => {
    const check = () => setFull(useSettings.getState().introBuild === null);
    if (useSettings.persist.hasHydrated()) check();
    else return useSettings.persist.onFinishHydration(check);
  }, []);
  const done = useCallback(() => {
    useSettings.getState().setIntroBuild(APP_BUILD);
    const landing = useIncoming.getState().landing;
    useIncoming.setState({ introDone: true, landing: null });
    router.replace('/chat');
    // Lo que se pidió desde fuera (calendario, audio compartido) queda encima del chat, para poder volver.
    if (landing) router.push(landing);
  }, []);
  // `fill`: en una tableta la columna máxima (840 dp) dejaba el fondo de la intro como un rectángulo con dos bordes verticales (probadora Lucía).
  return <Screen bar={false} side={false} fill>{full === null ? null : <Intro full={full} onDone={done} />}</Screen>;
}
