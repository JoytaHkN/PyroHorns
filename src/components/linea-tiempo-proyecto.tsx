/**
 * P058 B: la línea de tiempo (Gantt) de un tablero, con el estilo de las lecciones: panel con cuadrícula, una barra por tarjeta
 * (gris = hecha, azul = haciendo, del color del tema = pendiente; borde rojo = vencida), la línea de hoy con halo y el eje de fechas.
 * Tocar una fila abre la tarjeta.
 */
import { Pressable, View } from 'react-native';
import { PanelCuadricula } from '@/components/panel-cuadricula';
import { T } from '@/components/text';
import { iconoTipo, marcasEje, sumarDias, type Column, type LineaTiempo } from '@/lib/proyectos';
import { usePalette } from '@/theme/use-palette';

const ETIQUETA = 104;
const FILA = 30;
const EJE = 22;

const corta = (dia: string) => new Date(`${dia}T12:00:00`).toLocaleDateString('es', { day: 'numeric', month: 'short' });

const largo = (dia: string) => new Date(`${dia}T12:00:00`).toLocaleDateString('es', { day: 'numeric', month: 'long' });

export function LineaTiempoProyecto({ linea, onAbrir }: { linea: LineaTiempo; onAbrir: (id: string) => void }) {
  const pal = usePalette();
  const color = (c: Column) => (c === 'hecho' ? pal.muted : c === 'haciendo' ? '#3B82F6' : pal.ink);
  const alto = EJE + Math.max(1, linea.filas.length) * FILA + 10;
  return (
    <PanelCuadricula alto={alto}>
      {(ancho) => {
        if (!ancho) return null;
        const x0 = ETIQUETA;
        const w = Math.max(40, ancho - x0 - 10);
        const dia = w / linea.dias;
        const xDe = (d: number) => x0 + d * dia;
        return (
          <View style={{ flex: 1 }}>
            {marcasEje(linea).map((m) => (
              <View key={m.pos} pointerEvents="none" style={{ position: 'absolute', top: 4, left: Math.min(ancho - 52, Math.max(x0 - 4, xDe(m.pos) + dia / 2 - 24)), width: 48, alignItems: 'center' }}>
                <T size={9} tone="muted" maxFontSizeMultiplier={1.1} numberOfLines={1}>{corta(m.dia)}</T>
              </View>
            ))}
            {/* Hoy: una línea con halo de arriba abajo. */}
            <View pointerEvents="none" style={{ position: 'absolute', top: EJE - 4, bottom: 4, left: xDe(linea.hoy) + dia / 2 - 1, width: 2, borderRadius: 1, backgroundColor: pal.ink, opacity: 0.6, boxShadow: `0 0 8px ${pal.glow}` }} />
            {linea.filas.length === 0 ? (
              <View style={{ position: 'absolute', top: EJE, left: 12, right: 12 }}>
                <T size={12} tone="muted">Ninguna tarjeta tiene fechas todavía.</T>
              </View>
            ) : null}
            {linea.filas.map((f, i) => {
              const top = EJE + i * FILA;
              const left = xDe(f.ini) + 1;
              const width = Math.max(8, (f.fin - f.ini + 1) * dia - 2);
              return (
                <Pressable
                  key={f.id}
                  onPress={() => onAbrir(f.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`${f.title}: del ${largo(sumarDias(linea.desde, f.ini))} al ${largo(sumarDias(linea.desde, f.fin))}${f.vencida ? ', vencida' : ''}`}
                  style={{ position: 'absolute', top, left: 0, right: 0, height: FILA }}
                >
                  <View style={{ position: 'absolute', left: 8, width: ETIQUETA - 12, top: 0, bottom: 0, justifyContent: 'center' }}>
                    <T size={11} weight={f.column === 'haciendo' ? 'semibold' : 'regular'} numberOfLines={1} maxFontSizeMultiplier={1.15} style={f.column === 'hecho' ? { opacity: 0.6 } : undefined}>
                      {`${iconoTipo(f.tipo)} ${f.title}`}
                    </T>
                  </View>
                  <View
                    style={{
                      position: 'absolute',
                      left,
                      width,
                      top: 8,
                      height: FILA - 16,
                      borderRadius: 7,
                      backgroundColor: color(f.column),
                      opacity: f.column === 'hecho' ? 0.55 : 0.9,
                      borderWidth: f.vencida ? 2 : 0,
                      borderColor: pal.error,
                      boxShadow: f.column === 'haciendo' ? '0 0 10px rgba(59,130,246,0.5)' : undefined,
                    }}
                  />
                </Pressable>
              );
            })}
          </View>
        );
      }}
    </PanelCuadricula>
  );
}
