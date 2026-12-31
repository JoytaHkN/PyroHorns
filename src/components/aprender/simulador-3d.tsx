/**
 * P068 (decidido: «simuladores 3D (teardown) en las lecciones de hardware», con el mismo «Estudia con…»: OpenCode y luego Claude Code):
 * en las lecciones con piezas físicas, un simulador 3D que se desarma. Se fabrica una vez por lección y queda guardado.
 */
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { SectionLabel } from '@/components/list';
import { PaginaAnimada } from '@/components/pagina-animada';
import { Chip, Pill } from '@/components/premium';
import { Spinner } from '@/components/spinner';
import { T } from '@/components/text';
import { carpetaSimulador, pedidoSimulador } from '@/lib/animacion';
import { crearAnimacion, existe } from '@/lib/animacion-run';
import { errorSummary } from '@/lib/log';
import { useSeconds } from '@/lib/use-seconds';
import { useAprender } from '@/store/aprender';

/** Con qué nombre se elige el modelo de estudio de «Aprender informática». */
export const ESTUDIO_APRENDER = 'Aprender informática';

export function Simulador3D({ clave, titulo, resumen }: { clave: string; titulo: string; resumen: string }) {
  const pedido = pedidoSimulador(clave, titulo, resumen);
  const guardada = useAprender((s) => s.simuladores?.[clave]);
  const [haciendo, setHaciendo] = useState<{ quien: string; linea: string } | null>(null);
  const corte = useRef<AbortController | null>(null);
  const seconds = useSeconds(!!haciendo);
  if (!pedido) return null;
  const ruta = guardada && existe(guardada) ? guardada : null;

  const crear = async () => {
    if (haciendo) return;
    const control = new AbortController();
    corte.current = control;
    setHaciendo({ quien: '', linea: 'Preparando…' });
    try {
      const { html } = await crearAnimacion(ESTUDIO_APRENDER, pedido, {
        carpeta: carpetaSimulador(clave),
        ruta: '/aprender',
        signal: control.signal,
        onTurno: (quien) => setHaciendo({ quien, linea: 'Preparando…' }),
        onLinea: (linea) => setHaciendo((h) => (h ? { ...h, linea: linea.slice(0, 120) } : h)),
      });
      useAprender.getState().setSimulador(clave, html);
    } catch (e) {
      if (!control.signal.aborted) Alert.alert('No se pudo crear el simulador', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setHaciendo(null);
    }
  };

  return (
    <>
      <SectionLabel>🧩 Simulador 3D</SectionLabel>
      <Glass style={{ borderRadius: 18, padding: 14, gap: 10 }}>
        {ruta && !haciendo ? (
          <PaginaAnimada ruta={ruta} alto={420} pie={<Chip label="↻ Hacerlo de nuevo" soft onPress={() => void crear()} />} />
        ) : haciendo ? (
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Spinner />
              <T size={13} style={{ flex: 1 }}>{`Armando el simulador${haciendo.quien ? ` con ${haciendo.quien}` : ''} · ${seconds} s`}</T>
              <Pill small label="Detener" onPress={() => corte.current?.abort()} />
            </View>
            <T size={11} tone="muted" numberOfLines={2}>{haciendo.linea}</T>
          </View>
        ) : (
          <View style={{ gap: 8 }}>
            <T size={13}>{`Las piezas de esta lección en 3D: ${pedido.pedido.replace(/^un simulador 3D interactivo de /, '').split('. ')[0]}.`}</T>
            <T size={11} tone="muted">Lo arma OpenCode o Claude Code con la habilidad teardown (la primera vez instala las habilidades y Chromium, ≈ 300 MB). Tarda unos minutos, sigue aunque salgas de la app y queda guardado.</T>
            <View style={{ flexDirection: 'row' }}>
              <Pill small primary label="Crear el simulador 3D" onPress={() => void crear()} />
            </View>
          </View>
        )}
      </Glass>
    </>
  );
}
