/**
 * P096: la hoja «🎬 Ver como video». Reproduce el video didáctico (lección, repaso de tarjetas) y deja guardarlo como .mp4.
 * La voz del teléfono es un interruptor (apagado por defecto) y vale igual para ver y para grabar.
 */
import { useToast } from 'heroui-native';
import { useMemo, useRef, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { Chip, Pill } from '@/components/premium';
import { Sheet } from '@/components/sheet';
import { T } from '@/components/text';
import { errorSummary } from '@/lib/log';
import { ACENTOS_VIDEO, FUENTES_VIDEO, type FuenteVideo } from '@/lib/video/estilo';
import { revisarGuion } from '@/lib/video/revision';
import { useVideoEstilo } from '@/store/video-estilo';
import { exportarVideo } from '@/lib/video/exportar';
import { escalarDuraciones, type Diagrama, type Guion } from '@/lib/video/guion';
import { useSettings } from '@/store/settings';
import { ReproductorVideo } from './reproductor';

export interface DatosVideo {
  guion: Guion;
  diagrama?: Diagrama | null;
  titulo: string;
  /** Nombre del archivo (sin extensión). */
  nombre: string;
  carpeta: string;
  galeria: string;
}

export function VideoSheet({ open, onClose, datos }: { open: boolean; onClose: () => void; datos: DatosVideo }) {
  const { toast } = useToast();
  const { height } = useWindowDimensions();
  const voz = useSettings((s) => s.videoVoz);
  const [grabando, setGrabando] = useState<{ texto: string; parte: number } | null>(null);
  const corte = useRef<AbortController | null>(null);
  // El video ocupa casi toda la hoja (antes 60 % de la pantalla): queda sitio justo para el título, los botones y la nota.
  const alto = Math.max(320, Math.min(height - 300, 900));
  const ritmo = useSettings((s) => s.speechRate) || 1;
  // Con la voz del teléfono, cada escena dura lo que tarda en leerla a la velocidad elegida (más lenta = escena más larga).
  const guion = useMemo(() => (voz ? escalarDuraciones(datos.guion, 1 / ritmo) : datos.guion), [datos.guion, voz, ritmo]);

  const estilo = useVideoEstilo((s) => s.estilo);
  const avisos = useMemo(() => revisarGuion(guion), [guion]);
  const [verEstilo, setVerEstilo] = useState(false);

  const guardar = async () => {
    if (grabando) return;
    const control = new AbortController();
    corte.current = control;
    setGrabando({ texto: 'Preparando…', parte: 0 });
    try {
      const { galeria } = await exportarVideo({ ...datos, conVoz: voz, estilo, avance: setGrabando, signal: control.signal });
      toast.show({ label: `Video guardado en Películas → PyroHorns → ${datos.galeria}`, description: galeria.startsWith('file://') ? undefined : galeria });
    } catch (e) {
      if (!control.signal.aborted) toast.show({ variant: 'danger', label: 'No se pudo guardar el video', description: e instanceof Error ? e.message : errorSummary(e) });
    } finally {
      setGrabando(null);
    }
  };

  return (
    <Sheet open={open} onClose={() => { corte.current?.abort(); onClose(); }} full>
      <View style={{ gap: 10 }}>
        <T weight="semibold" size={16} numberOfLines={1}>{`🎬 ${datos.titulo}`}</T>
        {open ? <ReproductorVideo guion={guion} diagrama={datos.diagrama ?? null} titulo={datos.titulo} conVoz={voz} alto={alto} /> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
          <Pill small label={voz ? '🔊 Voz: encendida' : '🔇 Voz: apagada'} onPress={() => useSettings.getState().setVideoVoz(!voz)} />
          {grabando ? (
            <Pill small label="Cancelar" onPress={() => corte.current?.abort()} />
          ) : (
            <Pill small primary label="💾 Guardar como video" onPress={() => void guardar()} />
          )}
        </View>
        <Pill small label={verEstilo ? 'Cerrar el estilo' : '🎨 Estilo de los videos'} onPress={() => setVerEstilo((v) => !v)} />
        {verEstilo ? (
          <View style={{ gap: 8 }}>
            <T size={12} tone="muted">Vale para todos los videos de la app y se recuerda.</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {ACENTOS_VIDEO.map((a) => (
                <Chip key={a.nombre} label={a.nombre} soft={estilo.acento !== a.acento} onPress={() => useVideoEstilo.getState().cambiar({ acento: a.acento, acento2: a.acento2 })} />
              ))}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {(Object.keys(FUENTES_VIDEO) as FuenteVideo[]).map((f) => (
                <Chip key={f} label={FUENTES_VIDEO[f].nombre} soft={estilo.fuente !== f} onPress={() => useVideoEstilo.getState().cambiar({ fuente: f })} />
              ))}
            </View>
          </View>
        ) : null}
        {avisos.length ? (
          <View style={{ gap: 2 }}>
            <T size={12} weight="semibold">{`🔎 Revisión: ${avisos.length} ${avisos.length === 1 ? 'detalle' : 'detalles'}`}</T>
            {avisos.slice(0, 3).map((a, i) => <T key={i} size={11} tone="muted">{`• ${a.texto}`}</T>)}
          </View>
        ) : (
          <T size={11} tone="muted">🔎 Revisión: sin detalles.</T>
        )}
        {grabando ? (
          <View accessibilityLiveRegion="polite" style={{ gap: 2 }}>
            <T size={12} tone="muted" numberOfLines={2}>{`${Math.round(grabando.parte * 100)} % · ${grabando.texto}`}</T>
            <T size={11} tone="muted">Tarda varios minutos y sigue aunque salgas de esta hoja (la primera vez baja ffmpeg y Chromium).</T>
          </View>
        ) : (
          <T size={11} tone="muted" style={{ textAlign: 'center' }}>{voz ? 'La voz lee cada escena; el video guardado también lleva voz.' : 'Sin voz: el video se ve y se guarda mudo. Enciende la voz para oírlo.'}</T>
        )}
      </View>
    </Sheet>
  );
}
