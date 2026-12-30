/**
 * Cómo se dibujan los bloques de presentación (P029): tarjetas con sus botones, la comparación con la recomendada destacada y
 * la lista para marcar. La lectura está en `lib/bloques-ricos.ts`; los ```detalles se dibujan en `markdown.tsx` (llevan Markdown).
 */
import { useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { avanceLista, enlaceComoLlegar, enlaceLlamar, type Casilla, type Comparacion, type Tarjeta } from '@/lib/bloques-ricos';
import { tapFeedback } from '@/lib/haptic';
import { log } from '@/lib/log';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';
import { tableColumnWidths } from './markdown-parse';
import { MapaTarjeta } from './bloques-visuales';
import { Pill } from './premium';
import { T } from './text';

const abrir = (url: string) => {
  tapFeedback();
  Linking.openURL(url).catch((e: unknown) => log.warn('bloque.link_failed', { error: String(e).slice(0, 80) }));
};

function Etiqueta({ texto, fuerte }: { texto: string; fuerte?: boolean }) {
  const pal = usePalette();
  return (
    <View style={{ alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, borderWidth: 1, borderColor: fuerte ? pal.text : pal.line, backgroundColor: fuerte ? pal.surface2 : 'transparent' }}>
      <T size={11} weight="semibold">{texto}</T>
    </View>
  );
}

/** Tarjetas de lugares, productos u opciones: nombre, estado, datos y botones que se abren con un toque. */
export function TarjetasBloque({ tarjetas, selectable }: { tarjetas: Tarjeta[]; selectable?: boolean | undefined }) {
  const pal = usePalette();
  return (
    <View style={{ gap: 8 }}>
      {tarjetas.map((t, i) => (
        <View key={i} style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 14, padding: 12, gap: 6, backgroundColor: pal.surface }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <T size={15} weight="semibold" selectable={selectable} style={{ flexShrink: 1 }}>{t.titulo}</T>
            {t.estado ? <Etiqueta texto={t.estado} /> : null}
          </View>
          {t.coordenadas ? <MapaTarjeta lat={t.coordenadas.lat} lon={t.coordenadas.lon} nombre={t.titulo} /> : null}
          {t.direccion ? <T size={13} tone="muted" selectable={selectable}>{`📍 ${t.direccion}`}</T> : null}
          {t.telefono ? <T size={13} tone="muted" selectable={selectable}>{`📞 ${t.telefono}`}</T> : null}
          {t.campos.map((c, k) => (
            <T key={k} size={13} selectable={selectable}>
              <T size={13} weight="semibold">{`${c.clave}: `}</T>
              {c.valor}
            </T>
          ))}
          {t.notas.map((n, k) => (
            <T key={`n${k}`} size={13} tone="muted" selectable={selectable}>{`• ${n}`}</T>
          ))}
          {t.telefono || t.direccion || t.web ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
              {t.telefono ? <Pill small label="📞 Llamar" onPress={() => abrir(enlaceLlamar(t.telefono!))} /> : null}
              {t.direccion ? <Pill small label="🗺 Cómo llegar" onPress={() => abrir(enlaceComoLlegar(t.direccion!))} /> : null}
              {t.web ? <Pill small icon="globe" label="Abrir" onPress={() => abrir(t.web!)} /> : null}
            </View>
          ) : null}
        </View>
      ))}
    </View>
  );
}

/** Comparación: la tabla con la columna recomendada destacada (⭐) y la conclusión debajo. */
export function CompararBloque({ comparacion, selectable }: { comparacion: Comparacion; selectable?: boolean | undefined }) {
  const pal = usePalette();
  const scale = useSettings((s) => s.uiFontScale);
  const { filas, recomendada, conclusion } = comparacion;
  const widths = tableColumnWidths(filas, Math.round(15 * scale));
  const rec = recomendada > 0 ? filas[0]![recomendada] : undefined;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 12, overflow: 'hidden' }}>
        <ScrollView horizontal showsHorizontalScrollIndicator keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }}>
          <View style={{ flexGrow: 1 }}>
            {filas.map((fila, r) => (
              <View key={r} style={{ flexDirection: 'row', borderTopWidth: r ? 1 : 0, borderColor: pal.line, backgroundColor: r ? 'transparent' : pal.surface2 }}>
                {fila.map((celda, c) => (
                  <View
                    key={c}
                    style={{
                      flexGrow: 1,
                      flexShrink: 0,
                      flexBasis: widths[c] ?? 0,
                      padding: 8,
                      borderLeftWidth: c ? 1 : 0,
                      borderColor: pal.line,
                      backgroundColor: c === recomendada ? 'rgba(255,106,26,0.14)' : 'transparent',
                    }}
                  >
                    <T size={13} weight={r === 0 || c === 0 ? 'semibold' : 'regular'} selectable={selectable}>
                      {r === 0 && c === recomendada ? `⭐ ${celda}` : celda}
                    </T>
                  </View>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
      {rec || conclusion ? (
        <View style={{ borderLeftWidth: 3, borderLeftColor: pal.text, paddingLeft: 10, gap: 2 }}>
          {rec ? <T size={13} weight="semibold">{`Recomendada: ${rec}`}</T> : null}
          {conclusion ? <T size={13} selectable={selectable}>{conclusion}</T> : null}
        </View>
      ) : null}
    </View>
  );
}

/** Lista para marcar con el avance. Lo marcado vive mientras la respuesta está en pantalla (no cambia la respuesta guardada). */
export function ListaBloque({ casillas }: { casillas: Casilla[] }) {
  const pal = usePalette();
  const [marcadas, setMarcadas] = useState(() => casillas.map((c) => c.hecha));
  const total = marcadas.filter(Boolean).length;
  return (
    <View style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 14, padding: 10, gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 }}>
        <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: pal.line, overflow: 'hidden' }}>
          <View style={{ width: `${casillas.length ? (total / casillas.length) * 100 : 0}%`, height: 4, backgroundColor: pal.text }} />
        </View>
        <T size={11} tone="muted">{avanceLista(marcadas)}</T>
      </View>
      {casillas.map((c, i) => {
        const on = !!marcadas[i];
        return (
          <Pressable
            key={i}
            onPress={() => {
              tapFeedback();
              setMarcadas((m) => m.map((x, k) => (k === i ? !x : x)));
            }}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={c.texto}
            style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 5 }}
          >
            <View style={{ width: 20, height: 20, marginTop: 1, borderRadius: 6, borderWidth: 2, borderColor: on ? pal.text : pal.line, backgroundColor: on ? pal.text : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              {on ? <T size={12} weight="bold" style={{ color: pal.bg }}>✓</T> : null}
            </View>
            <T size={14} tone={on ? 'muted' : undefined} style={{ flex: 1, textDecorationLine: on ? 'line-through' : 'none' }}>
              {c.texto}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}
