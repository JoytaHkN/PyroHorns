/**
 * P056: las guías de pasos con el estilo de las lecciones: «Paso N de M» con puntos de avance, cada paso en una tarjeta con su número
 * (anillo y halo en el que toca; ✓ y plegado en los hechos), sub-pasos con ficha («1-A») y comandos en un recuadro con «Copiar».
 * También el avance de un proceso en curso (un inicio de sesión) como una línea de pasos.
 */
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Glass } from '@/components/glass';
import { T } from '@/components/text';
import { pasoActual, textoAvance, type PasoEnCurso } from '@/lib/guias';
import { useGuias } from '@/store/guias';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';

const SIN_HECHOS: number[] = [];

function useHechos(guia: string): number[] {
  return useGuias((s) => s.hechos[guia] ?? SIN_HECHOS);
}

/** El número del paso en su círculo: ✓ si está hecho; anillo y halo si es el que toca. */
export function Numero({ n, estado, tam = 30 }: { n: number | string; estado: 'hecho' | 'actual' | 'pendiente'; tam?: number }) {
  const pal = usePalette();
  const hecho = estado === 'hecho';
  const actual = estado === 'actual';
  return (
    <View
      style={{
        width: tam,
        height: tam,
        borderRadius: tam / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: hecho ? pal.ink : actual ? pal.surface2 : pal.bg,
        borderWidth: actual ? 2 : 1,
        borderColor: hecho || actual ? pal.ink : pal.line,
        boxShadow: actual ? `0 0 14px ${pal.glow}` : undefined,
      }}
    >
      <T size={tam * 0.42} weight="bold" maxFontSizeMultiplier={1.1} style={{ color: hecho ? pal.bg : pal.text }}>{hecho ? '✓' : String(n)}</T>
    </View>
  );
}

/** «Paso N de M» con un punto por paso (lleno = hecho, largo = el que toca) y «Empezar de nuevo» si hay alguno marcado. */
export { useHechos };

export function AvanceGuia({ guia, titulos, opcionales = [] }: { guia: string; titulos: string[]; opcionales?: number[] }) {
  const pal = usePalette();
  const hechos = useHechos(guia);
  const total = titulos.length;
  const actual = pasoActual(hechos, total, opcionales);
  const texto = textoAvance(hechos, total, opcionales);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} accessibilityLabel={`${texto}${actual ? `: ${titulos[actual - 1]}` : ''}`}>
      <View style={{ borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, backgroundColor: actual === null ? pal.ink : pal.surface2 }}>
        <T size={11} weight="semibold" maxFontSizeMultiplier={1.2} style={actual === null ? { color: pal.bg } : undefined}>{texto}</T>
      </View>
      <View style={{ flex: 1, flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
        {titulos.map((_, i) => {
          const n = i + 1;
          const hecho = hechos.includes(n);
          return <View key={n} style={{ width: n === actual ? 18 : 7, height: 7, borderRadius: 4, backgroundColor: hecho || n === actual ? pal.ink : pal.line, opacity: hecho ? 0.55 : 1 }} />;
        })}
      </View>
      {hechos.length ? (
        <Pressable onPress={() => useGuias.getState().reiniciar(guia)} accessibilityRole="button" hitSlop={8}>
          <T size={11} tone="muted" maxFontSizeMultiplier={1.2}>↺ Empezar de nuevo</T>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * Un paso de la guía en su tarjeta. Tocar «Marcar hecho» lo pliega (queda su título con ✓); tocar el título de uno hecho lo vuelve a
 * abrir para consultarlo. El que toca lleva el borde y el halo.
 */
export function PasoTarjeta({ guia, n, total, titulo, detalle, opcionales = [], soloActual = false, children }: { guia: string; n: number; total: number; titulo: string; detalle?: string; opcionales?: number[]; /** P097: los pasos que aún no tocan también van plegados (se abren tocando su título). */ soloActual?: boolean; children: ReactNode }) {
  const pal = usePalette();
  const hechos = useHechos(guia);
  const hecho = hechos.includes(n);
  const actual = pasoActual(hechos, total, opcionales) === n;
  const [abierto, setAbierto] = useState(false);
  const plegable = hecho || (soloActual && !actual);
  const plegado = plegable && !abierto;
  return (
    <Glass raised style={[{ borderRadius: 22, padding: 12, gap: 10 }, actual ? { borderColor: pal.ink, borderTopColor: pal.ink } : null]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Numero n={n} estado={hecho ? 'hecho' : actual ? 'actual' : 'pendiente'} />
        <Pressable
          style={{ flex: 1 }}
          disabled={!plegable}
          onPress={() => setAbierto((v) => !v)}
          accessibilityRole={plegable ? 'button' : 'header'}
          accessibilityLabel={`Paso ${n}: ${titulo}${hecho ? (plegado ? '. Hecho; tocar para verlo' : '. Hecho') : plegado ? '. Tocar para verlo' : ''}`}
        >
          <T size={14} weight="semibold" style={plegado ? { opacity: 0.7 } : undefined}>{titulo}</T>
          {detalle && !plegado ? <T size={11} tone="muted">{detalle}</T> : null}
        </Pressable>
        <Pressable
          onPress={() => {
            useGuias.getState().alternar(guia, n, total);
            setAbierto(false);
          }}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: hecho }}
          accessibilityLabel={hecho ? `Desmarcar el paso ${n}` : `Marcar el paso ${n} como hecho`}
          hitSlop={8}
          style={({ pressed }) => ({ borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: pal.line, opacity: pressed ? 0.6 : 1 })}
        >
          <T size={11} weight="semibold" maxFontSizeMultiplier={1.2}>{hecho ? 'Hecho ✓' : 'Marcar hecho'}</T>
        </Pressable>
      </View>
      {plegado ? null : children}
    </Glass>
  );
}

/** Un sub-paso: su ficha («1-A») y su título. */
export function SubPaso({ id, titulo }: { id: string; titulo: string }) {
  const pal = usePalette();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
      <View style={{ borderRadius: 7, paddingHorizontal: 6, paddingVertical: 1, backgroundColor: pal.surface2, borderWidth: 1, borderColor: pal.line }}>
        <T size={10} weight="mono" maxFontSizeMultiplier={1.2} style={{ color: pal.ink }}>{id}</T>
      </View>
      <T size={13} weight="semibold" style={{ flex: 1 }}>{titulo}</T>
    </View>
  );
}

/** Un comando para pegar: en su recuadro, seleccionable, con «Copiar» arriba a la derecha. */
export function Comando({ texto, onCopiar, etiqueta = 'Copiar' }: { texto: string; onCopiar: () => void; etiqueta?: string }) {
  const pal = usePalette();
  return (
    <View style={{ borderRadius: 12, borderWidth: 1, borderColor: pal.line, backgroundColor: pal.surface2, paddingLeft: 10, paddingRight: 6, paddingVertical: 8, flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
      <T size={11} selectable style={{ flex: 1, fontFamily: fonts.mono }}>{texto}</T>
      <Pressable onPress={onCopiar} accessibilityRole="button" accessibilityLabel={etiqueta} hitSlop={8} style={({ pressed }) => ({ borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, backgroundColor: pal.bg, borderWidth: 1, borderColor: pal.line, opacity: pressed ? 0.6 : 1 })}>
        <T size={11} weight="semibold" maxFontSizeMultiplier={1.2}>{`⧉ ${etiqueta}`}</T>
      </Pressable>
    </View>
  );
}

/** El avance de un proceso en curso: cada paso con su círculo, unidos por una línea; el actual con halo. */
export function PasosEnCurso({ pasos, extra }: { pasos: PasoEnCurso[]; extra?: ReactNode }) {
  const pal = usePalette();
  return (
    <View accessibilityLabel={`Pasos: ${pasos.map((p, i) => `${i + 1}, ${p.titulo}, ${p.estado}`).join('; ')}`}>
      {pasos.map((p, i) => (
        <View key={p.titulo} style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ alignItems: 'center', width: 22 }}>
            <Numero n={i + 1} estado={p.estado} tam={22} />
            {i < pasos.length - 1 ? <View style={{ flex: 1, width: 2, minHeight: 8, marginVertical: 2, backgroundColor: p.estado === 'hecho' ? pal.ink : pal.line, opacity: p.estado === 'hecho' ? 0.5 : 1 }} /> : null}
          </View>
          <View style={{ flex: 1, paddingBottom: i < pasos.length - 1 ? 8 : 0, paddingTop: 2 }}>
            <T size={12} weight={p.estado === 'actual' ? 'semibold' : 'regular'} tone={p.estado === 'pendiente' ? 'muted' : 'text'}>{p.titulo}</T>
            {p.estado === 'actual' && extra ? <View style={{ marginTop: 6 }}>{extra}</View> : null}
          </View>
        </View>
      ))}
    </View>
  );
}
