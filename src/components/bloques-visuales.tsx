/**
 * Cómo se dibujan los bloques visuales (P119, etapa 3): gráfico de barras o líneas, diagrama por capas, línea de tiempo y el mapa de
 * una tarjeta. La lectura y la geometría están en `lib/bloques-visuales.ts`; aquí solo se pinta (SVG y vistas).
 */
import { useState } from 'react';
import { Image, Linking, Pressable, ScrollView, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Polygon, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import {
  enlaceMapa,
  geometriaDiagrama,
  geometriaGrafico,
  numeroCorto,
  teselasMapa,
  type Diagrama,
  type Grafico,
  type Hito,
} from '@/lib/bloques-visuales';
import { useSettings } from '@/store/settings';
import { usePalette, useTheme } from '@/theme/use-palette';
import { T } from './text';

/** Colores de las series: el del tema primero y luego tonos que se distinguen en claro y en oscuro. */
function useColores(): string[] {
  const theme = useTheme();
  return [theme.colors[1] ?? '#FF6A1A', '#3B82F6', '#22A06B', '#B45CD6'];
}

/** Mide el ancho disponible (los SVG necesitan números). */
function useAncho(): [number, (e: LayoutChangeEvent) => void] {
  const [ancho, setAncho] = useState(0);
  return [ancho, (e) => setAncho(Math.round(e.nativeEvent.layout.width))];
}

export function GraficoBloque({ grafico }: { grafico: Grafico }) {
  const pal = usePalette();
  const colores = useColores();
  const escalaLetra = useSettings((s) => s.uiFontScale);
  const [ancho, medir] = useAncho();
  const alto = Math.round(190 * Math.min(1.4, Math.max(1, escalaLetra)));
  const g = ancho > 0 ? geometriaGrafico(grafico, ancho, alto) : null;
  const letra = 10 * Math.min(1.4, escalaLetra);
  const resumen = grafico.series
    .map((s) => `${s.nombre ? `${s.nombre}: ` : ''}${grafico.etiquetas.map((e, i) => `${e} ${numeroCorto(s.valores[i] ?? 0)}`).join(', ')}`)
    .join('. ');
  return (
    <View style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 14, padding: 10, gap: 6, backgroundColor: pal.surface }}>
      {grafico.titulo ? <T size={14} weight="semibold">{grafico.titulo}</T> : null}
      {grafico.unidad ? <T size={11} tone="muted">{grafico.unidad}</T> : null}
      <View onLayout={medir} accessible accessibilityLabel={`Gráfico de ${grafico.tipo === 'barras' ? 'barras' : 'líneas'}. ${resumen}`}>
        {g ? (
          <Svg width={g.ancho} height={g.alto}>
            {g.marcas.map((m, i) => (
              <G key={`m${i}`}>
                <Line x1={g.x0} x2={g.x1} y1={m.y} y2={m.y} stroke={pal.line} strokeWidth={1} />
                <SvgText x={g.x0 - 6} y={m.y + 3} fontSize={letra} fill={pal.muted} textAnchor="end">{m.texto}</SvgText>
              </G>
            ))}
            {g.barras.map((b, i) => (
              <Rect key={`b${i}`} x={b.x} y={b.y} width={b.w} height={b.h} rx={3} fill={colores[b.serie % colores.length]} />
            ))}
            {g.lineas.map((l) => (
              <G key={`l${l.serie}`}>
                <Polyline points={l.puntos.map((p) => p.join(',')).join(' ')} fill="none" stroke={colores[l.serie % colores.length]} strokeWidth={2.5} strokeLinejoin="round" />
                {l.puntos.map((p, i) => (
                  <Circle key={i} cx={p[0]} cy={p[1]} r={3.2} fill={colores[l.serie % colores.length]} />
                ))}
              </G>
            ))}
            {g.etiquetas.map((e, i) => (
              <SvgText key={`e${i}`} x={e.x} y={g.alto - 6} fontSize={letra} fill={pal.muted} textAnchor="middle">
                {e.texto.length > 9 ? `${e.texto.slice(0, 8)}…` : e.texto}
              </SvgText>
            ))}
          </Svg>
        ) : (
          <View style={{ height: alto }} />
        )}
      </View>
      {grafico.series.length > 1 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {grafico.series.map((s, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: colores[i % colores.length] }} />
              <T size={12}>{s.nombre}</T>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export function DiagramaBloque({ diagrama }: { diagrama: Diagrama }) {
  const pal = usePalette();
  const colores = useColores();
  const [ancho, medir] = useAncho();
  const g = ancho > 0 ? geometriaDiagrama(diagrama, ancho) : null;
  const texto = (id: number) => diagrama.nodos[id]?.texto ?? '';
  const descripcion = diagrama.aristas.map((e) => `${texto(e.de)} hacia ${texto(e.a)}${e.etiqueta ? ` (${e.etiqueta})` : ''}`).join('; ');
  return (
    <View onLayout={medir} accessible accessibilityLabel={`Diagrama: ${descripcion}`} style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 14, padding: 10, backgroundColor: pal.surface }}>
      {g ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={g.ancho > ancho} scrollEnabled={g.ancho > ancho}>
          <View style={{ width: g.ancho, height: g.alto }}>
            <Svg width={g.ancho} height={g.alto} style={{ position: 'absolute' }}>
              {g.flechas.map((f, i) => {
                const ang = Math.atan2(f.y2 - f.y1, f.x2 - f.x1);
                const p = (d: number, a: number) => `${f.x2 - d * Math.cos(ang + a)},${f.y2 - d * Math.sin(ang + a)}`;
                return (
                  <G key={i}>
                    <Line x1={f.x1} y1={f.y1} x2={f.x2} y2={f.y2} stroke={pal.muted} strokeWidth={1.5} />
                    <Polygon points={`${f.x2},${f.y2} ${p(8, 0.45)} ${p(8, -0.45)}`} fill={pal.muted} />
                  </G>
                );
              })}
            </Svg>
            {g.cajas.map((b) => (
              <View key={b.id} style={{ position: 'absolute', left: b.x, top: b.y, width: b.w, height: b.h, borderRadius: 10, borderWidth: 1.5, borderColor: colores[0], backgroundColor: pal.bg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
                <T size={11} weight="semibold" numberOfLines={2} style={{ textAlign: 'center' }}>{b.texto}</T>
              </View>
            ))}
            {g.flechas.map((f, i) =>
              f.etiqueta ? (
                <View key={`t${i}`} pointerEvents="none" style={{ position: 'absolute', left: (f.x1 + f.x2) / 2 - 60, top: (f.y1 + f.y2) / 2 - 8, width: 120, alignItems: 'center' }}>
                  <T size={9} tone="muted" numberOfLines={1} style={{ backgroundColor: pal.surface2, paddingHorizontal: 4, borderRadius: 4 }}>{f.etiqueta}</T>
                </View>
              ) : null,
            )}
          </View>
        </ScrollView>
      ) : (
        <View style={{ height: 60 }} />
      )}
    </View>
  );
}

export function LineaTiempoBloque({ hitos, selectable }: { hitos: Hito[]; selectable?: boolean | undefined }) {
  const pal = usePalette();
  const colores = useColores();
  return (
    <View style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 14, padding: 12, backgroundColor: pal.surface }}>
      {hitos.map((h, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ alignItems: 'center', width: 14 }}>
            <View style={{ width: 12, height: 12, borderRadius: 6, marginTop: 3, backgroundColor: colores[0] }} />
            {i < hitos.length - 1 ? <View style={{ flex: 1, width: 2, backgroundColor: pal.line, marginVertical: 2 }} /> : null}
          </View>
          <View style={{ flex: 1, paddingBottom: i < hitos.length - 1 ? 12 : 0 }}>
            <T size={12} weight="semibold" style={{ color: colores[0] }} selectable={selectable}>{h.cuando}</T>
            <T size={14} selectable={selectable}>{h.que}</T>
          </View>
        </View>
      ))}
    </View>
  );
}

/** El mapa de una tarjeta: 4 teselas de OpenStreetMap con el lugar marcado; al tocarlo se abre en la app de mapas. */
export function MapaTarjeta({ lat, lon, nombre }: { lat: number; lon: number; nombre: string }) {
  const pal = usePalette();
  const [ancho, medir] = useAncho();
  const { teselas, px, py } = teselasMapa(lat, lon);
  const alto = 150;
  const k = ancho > 0 ? Math.max(ancho / 512, alto / 512) : 1;
  // El cuadro de 512 × 512 escalado, corrido para que el punto quede al centro.
  const dx = ancho / 2 - px * k;
  const dy = alto / 2 - py * k;
  return (
    <Pressable
      onLayout={medir}
      onPress={() => void Linking.openURL(enlaceMapa(lat, lon, nombre)).catch(() => {})}
      accessibilityRole="button"
      accessibilityLabel={`Mapa de ${nombre}. Abrir en la app de mapas`}
      style={{ height: alto, borderRadius: 10, overflow: 'hidden', backgroundColor: pal.surface2 }}
    >
      {ancho > 0
        ? teselas.map((t) => (
            <Image
              key={t.url}
              source={{ uri: t.url, headers: { 'User-Agent': 'PyroHorns (app de Android)' } }}
              style={{ position: 'absolute', left: dx + t.col * 256 * k, top: dy + t.fila * 256 * k, width: 256 * k, height: 256 * k }}
            />
          ))
        : null}
      <View pointerEvents="none" style={{ position: 'absolute', left: ancho / 2 - 9, top: alto / 2 - 24 }}>
        <T size={22}>📍</T>
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', right: 0, bottom: 0, backgroundColor: 'rgba(255,255,255,0.8)', paddingHorizontal: 4 }}>
        <T size={9} style={{ color: '#333' }}>© OpenStreetMap</T>
      </View>
    </Pressable>
  );
}
