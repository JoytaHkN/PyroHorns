/**
 * El artefacto «diagrama», dibujado siempre como SVG real (nunca texto ASCII): flujo, comparación, pirámide o ciclo,
 * según lo que haya detectado parseDiagram. Pensado para poder capturarse con react-native-view-shot y meterse en un
 * PDF (ver lib/cuaderno-pdf.ts).
 */
import { forwardRef, type ComponentRef } from 'react';
import { View } from 'react-native';
import Svg, { Circle, G, Path, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import { anchoCuaderno, parseDiagram } from '@/lib/cuaderno-diagram';
import { PanelCuadricula } from '@/components/panel-cuadricula';
import { T } from '@/components/text';
import { useTheme } from '@/theme/use-palette';

const WIDTH = 320;

/** Punta de flecha triangular apuntando hacia abajo, centrada en (x, y). */
function ArrowDown({ x, y, color }: { x: number; y: number; color: string }) {
  return <Polygon points={`${x - 7},${y} ${x + 7},${y} ${x},${y + 10}`} fill={color} />;
}

function wrap(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (next.length > maxChars && line) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

function Flujo({ steps, colors, ancho }: { steps: string[]; colors: readonly string[]; ancho: number }) {
  const boxH = 56;
  const gap = 28;
  const h = steps.length * boxH + (steps.length - 1) * gap + 20;
  return (
    <Svg width={ancho} height={(h * ancho) / WIDTH} viewBox={`0 0 ${WIDTH} ${h}`}>
      {steps.map((s, i) => {
        const y = 10 + i * (boxH + gap);
        const color = colors[i % colors.length]!;
        const lines = wrap(s, 34);
        return (
          <G key={i}>
            <Rect x={20} y={y} width={WIDTH - 40} height={boxH} rx={14} fill={color} opacity={0.16} stroke={color} strokeWidth={2} />
            <SvgText x={WIDTH / 2} y={y + 18} fontSize={11} fontWeight="bold" fill={color} textAnchor="middle">{`PASO ${i + 1}`}</SvgText>
            {lines.map((l, j) => (
              <SvgText key={j} x={WIDTH / 2} y={y + 34 + j * 13} fontSize={12} fill={color} textAnchor="middle">{l}</SvgText>
            ))}
            {i < steps.length - 1 ? (
              <>
                <Path d={`M ${WIDTH / 2} ${y + boxH} L ${WIDTH / 2} ${y + boxH + gap - 10}`} stroke={color} strokeWidth={2} />
                <ArrowDown x={WIDTH / 2} y={y + boxH + gap - 10} color={color} />
              </>
            ) : null}
          </G>
        );
      })}
    </Svg>
  );
}

function Comparacion({ a, b, pointsA, pointsB, colors, ancho }: { a: string; b: string; pointsA: string[]; pointsB: string[]; colors: readonly string[]; ancho: number }) {
  const rows = Math.max(pointsA.length, pointsB.length, 1);
  const rowH = 34;
  const h = 44 + rows * rowH + 10;
  const colW = (WIDTH - 30) / 2;
  const colorA = colors[0]!;
  const colorB = colors[2] ?? colors[1]!;
  return (
    <Svg width={ancho} height={(h * ancho) / WIDTH} viewBox={`0 0 ${WIDTH} ${h}`}>
      <Rect x={10} y={8} width={colW} height={28} rx={8} fill={colorA} />
      <Rect x={20 + colW} y={8} width={colW} height={28} rx={8} fill={colorB} />
      <SvgText x={10 + colW / 2} y={27} fontSize={13} fontWeight="bold" fill="#fff" textAnchor="middle">{a.slice(0, 18)}</SvgText>
      <SvgText x={20 + colW + colW / 2} y={27} fontSize={13} fontWeight="bold" fill="#fff" textAnchor="middle">{b.slice(0, 18)}</SvgText>
      {Array.from({ length: rows }).map((_, i) => {
        const y = 44 + i * rowH;
        return (
          <G key={i}>
            <Rect x={10} y={y} width={colW} height={rowH - 6} rx={8} fill={colorA} opacity={0.12} />
            <Rect x={20 + colW} y={y} width={colW} height={rowH - 6} rx={8} fill={colorB} opacity={0.12} />
            {pointsA[i] ? wrap(pointsA[i]!, 22).map((l, j) => <SvgText key={j} x={18} y={y + 17 + j * 11} fontSize={10} fill={colorA}>{l}</SvgText>) : null}
            {pointsB[i] ? wrap(pointsB[i]!, 22).map((l, j) => <SvgText key={j} x={28 + colW} y={y + 17 + j * 11} fontSize={10} fill={colorB}>{l}</SvgText>) : null}
          </G>
        );
      })}
    </Svg>
  );
}

function Piramide({ levels, colors, ancho }: { levels: string[]; colors: readonly string[]; ancho: number }) {
  const rowH = 46;
  const h = levels.length * rowH + 20;
  const minW = 60;
  return (
    <Svg width={ancho} height={(h * ancho) / WIDTH} viewBox={`0 0 ${WIDTH} ${h}`}>
      {levels.map((l, i) => {
        const frac = (i + 1) / levels.length;
        const w = minW + frac * (WIDTH - 40 - minW);
        const x = (WIDTH - w) / 2;
        const y = 10 + i * rowH;
        const color = colors[i % colors.length]!;
        return (
          <G key={i}>
            <Rect x={x} y={y} width={w} height={rowH - 8} rx={6} fill={color} opacity={0.85} />
            {wrap(l, Math.round(w / 6)).map((t, j) => (
              <SvgText key={j} x={WIDTH / 2} y={y + (rowH - 8) / 2 + j * 12 - (wrap(l, Math.round(w / 6)).length - 1) * 6 + 4} fontSize={11} fontWeight="bold" fill="#fff" textAnchor="middle">{t}</SvgText>
            ))}
          </G>
        );
      })}
    </Svg>
  );
}

function Ciclo({ stages, colors, ancho }: { stages: string[]; colors: readonly string[]; ancho: number }) {
  const size = WIDTH;
  const cx = size / 2;
  const cy = size / 2 + 6;
  const r = size / 2 - 56;
  const n = stages.length;
  const pos = stages.map((_, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  });
  return (
    <Svg width={ancho} height={ancho} viewBox={`0 0 ${size} ${size}`}>
      {pos.map((p, i) => {
        const next = pos[(i + 1) % n]!;
        const mx = (p.x + next.x) / 2;
        const my = (p.y + next.y) / 2;
        const dx = next.x - p.x;
        const dy = next.y - p.y;
        const angle = Math.atan2(dy, dx);
        const color = colors[i % colors.length]!;
        return (
          <G key={`arrow-${i}`}>
            <Path d={`M ${p.x} ${p.y} L ${next.x} ${next.y}`} stroke={color} strokeWidth={2} opacity={0.5} />
            <Polygon points={`${mx + 8},${my} ${mx - 5},${my - 5} ${mx - 5},${my + 5}`} fill={color} opacity={0.7} transform={`rotate(${(angle * 180) / Math.PI} ${mx} ${my})`} />
          </G>
        );
      })}
      {pos.map((p, i) => {
        const color = colors[i % colors.length]!;
        const lines = wrap(stages[i]!, 14);
        return (
          <G key={`node-${i}`}>
            <Circle cx={p.x} cy={p.y} r={38} fill={color} opacity={0.9} />
            {lines.map((l, j) => (
              <SvgText key={j} x={p.x} y={p.y + j * 11 - (lines.length - 1) * 5.5 + 4} fontSize={10} fontWeight="bold" fill="#fff" textAnchor="middle">{l}</SvgText>
            ))}
          </G>
        );
      })}
    </Svg>
  );
}

/**
 * P056: se adapta al ancho (de 240 a 480 puntos; el dibujo se escala entero, así la letra crece con él) y va en el panel de las
 * lecciones (cuadrícula suave). La vista con `ref` sigue siendo la que se captura para el PDF.
 */
export const Diagram = forwardRef<ComponentRef<typeof View>, { text: string; subject: string }>(function Diagram({ text }, ref) {
  const theme = useTheme();
  const data = parseDiagram(text);
  const colors = theme.orb;
  return (
    <View ref={ref} style={{ backgroundColor: 'transparent' }} collapsable={false}>
      <PanelCuadricula style={{ padding: 8, alignItems: 'center' }}>
        {(medido) => {
          if (!medido) return <View style={{ height: 200 }} />;
          const ancho = anchoCuaderno(medido - 16);
          return data.kind === 'flujo' ? (
            <Flujo steps={data.steps} colors={colors} ancho={ancho} />
          ) : data.kind === 'comparacion' ? (
            <Comparacion a={data.a} b={data.b} pointsA={data.pointsA} pointsB={data.pointsB} colors={colors} ancho={ancho} />
          ) : data.kind === 'piramide' ? (
            <Piramide levels={data.levels} colors={colors} ancho={ancho} />
          ) : data.kind === 'ciclo' ? (
            <Ciclo stages={data.stages} colors={colors} ancho={ancho} />
          ) : (
            <T size={13} tone="muted">No se pudo dibujar este diagrama; prueba a crearlo de nuevo.</T>
          );
        }}
      </PanelCuadricula>
    </View>
  );
});
