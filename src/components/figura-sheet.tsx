/**
 * P094: la hoja de «Ver como figura isométrica» del chat general. Un agente (OpenCode o Claude Code) hace la página con la habilidad
 * «anatomy» a partir de la respuesta; aquí se ve el avance y, al terminar, la figura con «⛶ Ampliar».
 */
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { PaginaAnimada } from '@/components/pagina-animada';
import { ProgresoCreacion } from '@/components/progreso-creacion';
import { Pill } from '@/components/premium';
import { Sheet } from '@/components/sheet';
import { T } from '@/components/text';
import { crearAnimacion } from '@/lib/animacion-run';
import { CADENA_FIGURAS, pedidoFigura } from '@/lib/figura-chat';
import { errorSummary } from '@/lib/log';
import { useSeconds } from '@/lib/use-seconds';

interface Estado {
  fase: 'haciendo' | 'lista' | 'error';
  quien: string;
  linea: string;
  ruta: string;
  error: string;
}

export function FiguraSheet({ respuesta, pregunta, open, onClose }: { respuesta: string; pregunta: string; open: boolean; onClose: () => void }) {
  const [e, setE] = useState<Estado>({ fase: 'haciendo', quien: '', linea: 'Preparando…', ruta: '', error: '' });
  const [intento, setIntento] = useState(0);
  const segundos = useSeconds(open && e.fase === 'haciendo');

  useEffect(() => {
    if (!open) return;
    const control = new AbortController();
    setE({ fase: 'haciendo', quien: '', linea: 'Preparando…', ruta: '', error: '' });
    crearAnimacion(CADENA_FIGURAS, pedidoFigura(respuesta, pregunta), {
      signal: control.signal,
      ruta: '/',
      onTurno: (quien) => setE((s) => ({ ...s, quien, linea: 'Armando la figura…' })),
      onLinea: (linea) => setE((s) => ({ ...s, linea: linea.slice(0, 120) })),
    }).then(
      ({ html }) => !control.signal.aborted && setE((s) => ({ ...s, fase: 'lista', ruta: html })),
      (err: unknown) => !control.signal.aborted && setE((s) => ({ ...s, fase: 'error', error: err instanceof Error ? err.message : errorSummary(err) })),
    );
    return () => control.abort();
  }, [open, respuesta, pregunta, intento]);

  return (
    <Sheet open={open} onClose={onClose} full>
      <View style={{ gap: 10 }}>
        <T weight="semibold" size={16}>Figura isométrica</T>
        {e.fase === 'haciendo' ? (
          <>
            <ProgresoCreacion tipo="figura" titulo="Armando la figura isométrica" quien={e.quien} segundos={segundos} linea={e.linea} onStop={onClose} />
            <T size={12} tone="muted">Si cierras esta hoja, se cancela.</T>
          </>
        ) : e.fase === 'error' ? (
          <>
            <T tone="muted" selectable>{e.error}</T>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pill label="Reintentar" onPress={() => setIntento((n) => n + 1)} />
              <Pill label="Cerrar" onPress={onClose} />
            </View>
          </>
        ) : (
          <PaginaAnimada ruta={e.ruta} alto={420} />
        )}
      </View>
    </Sheet>
  );
}
