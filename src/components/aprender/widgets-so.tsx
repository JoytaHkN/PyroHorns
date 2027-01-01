/** Simuladores de sistemas operativos: planificador, paginación y condición de carrera. */
import { useState } from 'react';
import { View } from 'react-native';
import { Pill } from '@/components/premium';
import { T } from '@/components/text';
import { race, REPL_SEQUENCES, replacement, schedule, translate, type ReplPolicy, type SchedAlgo } from '@/lib/aprender/simuladores';
import { textOn } from '@/theme/contrast';
import { usePalette } from '@/theme/use-palette';
import { Box, Choice, Out, SERIES, Small, Stepper, TONES } from './ui';

const NAMES = ['A', 'B', 'C', 'D'];

export function SchedulerWidget() {
  const pal = usePalette();
  const [algo, setAlgo] = useState<SchedAlgo>('fcfs');
  const [quantum, setQuantum] = useState(2);
  const [bursts, setBursts] = useState([5, 3, 1, 4]);
  const [count, setCount] = useState(3);
  const procs = NAMES.slice(0, count).map((name, i) => ({ name, arrival: i, burst: bursts[i]! }));
  const r = schedule(procs, algo, quantum);
  const total = r.slices.length ? r.slices[r.slices.length - 1]!.end : 1;
  return (
    <View style={{ gap: 10 }}>
      <Choice options={[{ key: 'fcfs' as const, label: 'Por llegada (FCFS)' }, { key: 'sjf' as const, label: 'Más corto primero' }, { key: 'rr' as const, label: 'Turnos (RR)' }]} value={algo} onChange={setAlgo} />
      {algo === 'rr' ? <Stepper label="Quantum (ms)" value={quantum} min={1} max={5} onChange={setQuantum} /> : null}
      <Stepper label="Procesos" value={count} min={2} max={4} onChange={setCount} />
      {procs.map((p, i) => (
        <Stepper key={p.name} label={`${p.name}: llega en ${p.arrival} ms, necesita`} value={p.burst} min={1} max={9} format={(v) => `${v} ms`} onChange={(v) => setBursts(bursts.map((b, j) => (j === i ? v : b)))} />
      ))}
      <View style={{ flexDirection: 'row', height: 34, borderRadius: 8, overflow: 'hidden', borderWidth: 1, borderColor: pal.line }} accessibilityLabel={`Orden en la CPU: ${r.slices.map((s) => s.name || 'libre').join(', ')}`}>
        {r.slices.map((s, i) => (
          <View key={i} style={{ flex: s.end - s.start, backgroundColor: s.name ? SERIES[NAMES.indexOf(s.name)] : pal.surface2, alignItems: 'center', justifyContent: 'center', borderRightWidth: 1, borderRightColor: pal.bg }}>
            <T size={12} weight="bold" style={{ color: s.name ? textOn(SERIES[NAMES.indexOf(s.name)]!) : pal.text }}>{s.name}</T>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T size={10} tone="muted">0</T>
        <T size={10} tone="muted">{`${total} ms`}</T>
      </View>
      <Box>
        {procs.map((p) => (
          <Out key={p.name} label={`Espera de ${p.name}`} value={`${r.waiting[p.name]} ms`} />
        ))}
        <Out label="Espera promedio" value={`${r.avgWait.toFixed(2).replace('.', ',')} ms`} tone="info" />
        <Out label="Retorno promedio" value={`${r.avgTurnaround.toFixed(2).replace('.', ',')} ms`} />
      </Box>
    </View>
  );
}

const PAGE = 4096;

export function PagingWidget() {
  const pal = usePalette();
  const [addr, setAddr] = useState(5000);
  const table: (number | null)[] = [3, 7, null, 2];
  const r = translate(addr, PAGE, table);
  return (
    <View style={{ gap: 10 }}>
      <Stepper label="Dirección virtual" value={addr} min={0} max={20000} step={100} onChange={setAddr} />
      <Box>
        <T size={11} tone="muted">Tabla de páginas (4 KB cada una)</T>
        {table.map((f, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 10, paddingVertical: 2, paddingHorizontal: 6, borderRadius: 6, backgroundColor: r.page === i ? pal.surface2 : 'transparent' }}>
            <T size={12} weight="mono" style={{ flex: 1 }}>{`página ${i}`}</T>
            <T size={12} weight="mono" style={{ color: f === null ? TONES.bad : pal.text }}>{f === null ? 'en disco' : `marco ${f}`}</T>
          </View>
        ))}
      </Box>
      <Out label="Página" value={`${addr} ÷ ${PAGE} = ${r.page}`} />
      <Out label="Desplazamiento" value={`${r.offset}`} />
      {r.outOfRange ? (
        <Out label="Resultado" value="Fuera de rango: error de segmentación" tone="bad" mono={false} />
      ) : r.physical === null ? (
        <Out label="Resultado" value="Fallo de página: el kernel la trae del disco" tone="bad" mono={false} />
      ) : (
        <Out label="Dirección física" value={`${r.frame} × ${PAGE} + ${r.offset} = ${r.physical}`} tone="ok" />
      )}
    </View>
  );
}

export function RaceWidget() {
  const [runs, setRuns] = useState<{ locked: boolean; value: number }[]>([]);
  const times = 1000;
  const run = (locked: boolean) => {
    const value = race(times, locked);
    setRuns((prev) => [{ locked, value }, ...prev].slice(0, 6));
  };
  return (
    <View style={{ gap: 10 }}>
      <Small>{`Dos hilos suman 1 al contador, ${times} veces cada uno. Debería quedar en ${times * 2}.`}</Small>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Pill small label="Sin candado" onPress={() => run(false)} />
        <Pill small icon="lock" label="Con candado" onPress={() => run(true)} />
      </View>
      {runs.length ? (
        <Box>
          {runs.map((r, i) => (
            <Out key={i} label={r.locked ? 'Con candado' : 'Sin candado'} value={`${r.value}${r.value === times * 2 ? ' ✓' : `  (se perdieron ${times * 2 - r.value})`}`} tone={r.value === times * 2 ? 'ok' : 'bad'} />
          ))}
        </Box>
      ) : null}
      <Small>Cada vez da distinto sin candado: depende de cuándo el planificador cambia de hilo.</Small>
    </View>
  );
}

const POLICIES: { key: ReplPolicy; label: string }[] = [
  { key: 'fifo', label: 'FIFO (el más antiguo)' },
  { key: 'lru', label: 'LRU (el menos reciente)' },
  { key: 'lfu', label: 'LFU (el menos usado)' },
  { key: 'opt', label: 'Óptimo (mira el futuro)' },
];

/** Páginas de memoria o entradas de una caché: quién sale cuando no cabe todo (P095). */
export function ReplacementWidget() {
  const pal = usePalette();
  const [seq, setSeq] = useState<keyof typeof REPL_SEQUENCES>('belady');
  const [policy, setPolicy] = useState<ReplPolicy>('fifo');
  const [frames, setFrames] = useState(3);
  const refs = [...REPL_SEQUENCES[seq]];
  const r = replacement(refs, frames, policy);
  const rate = Math.round((r.hits / refs.length) * 100);
  return (
    <View style={{ gap: 10 }}>
      <Choice options={[{ key: 'belady' as const, label: 'Belady' }, { key: 'clasica' as const, label: 'Clásica' }, { key: 'barrido' as const, label: 'Barrido' }]} value={seq} onChange={setSeq} />
      <Choice options={POLICIES} value={policy} onChange={setPolicy} />
      <Stepper label="Huecos (marcos de RAM o espacios de caché)" value={frames} min={2} max={5} onChange={setFrames} />
      <Box>
        {r.steps.map((s, i) => (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 1 }} accessibilityLabel={`Acceso ${i + 1}: ${s.ref}, ${s.hit ? 'acierto' : 'fallo'}${s.evicted !== null ? `, sale ${s.evicted}` : ''}`}>
            <T size={12} weight="mono" style={{ width: 22, color: pal.muted }}>{String(i + 1)}</T>
            <T size={13} weight="bold" style={{ width: 22 }}>{String(s.ref)}</T>
            <View style={{ flexDirection: 'row', gap: 3 }}>
              {s.slots.map((v, j) => (
                <View key={j} style={{ width: 24, height: 22, borderRadius: 5, borderWidth: 1, borderColor: v === s.ref ? (s.hit ? TONES.ok : TONES.bad) : pal.line, alignItems: 'center', justifyContent: 'center', backgroundColor: v === s.ref ? pal.surface2 : 'transparent' }}>
                  <T size={11} weight="mono">{v === null ? '·' : String(v)}</T>
                </View>
              ))}
            </View>
            <T size={12} weight="bold" style={{ width: 70, color: s.hit ? TONES.ok : TONES.bad }}>{s.hit ? '✓ acierto' : '✗ fallo'}</T>
            {s.evicted !== null ? <T size={11} tone="muted">{`sale ${s.evicted}`}</T> : null}
          </View>
        ))}
      </Box>
      <Box>
        <Out label="Fallos" value={`${r.faults} de ${refs.length}`} tone={r.faults > refs.length / 2 ? 'bad' : 'ok'} />
        <Out label="Aciertos" value={`${r.hits} (${rate} %)`} />
      </Box>
      <Small>Cada fila es un acceso: el recuadro marcado es donde quedó. Un fallo en memoria es un fallo de página; en una caché, ir a la base de datos.</Small>
    </View>
  );
}
