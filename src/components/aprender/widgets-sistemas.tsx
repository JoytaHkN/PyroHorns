/** Simuladores de diseño y arquitectura: caché, hash consistente, cubeta de fichas, percentiles y cálculo a ojo. */
import { useRef, useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Pill } from '@/components/premium';
import { T } from '@/components/text';
import { cacheLatency, capacity, humanBytes, modAssign, moved, percentile, ringAssign, ringPos, round, tokenBucket } from '@/lib/aprender/simuladores';
import { usePalette } from '@/theme/use-palette';
import { textOn } from '@/theme/contrast';
import { Box, Choice, Meter, Out, SERIES, Small, Stepper, TONES, useLegible } from './ui';

export function CacheWidget() {
  const [hit, setHit] = useState(90);
  const [db, setDb] = useState(50);
  const cacheMs = 1;
  const avg = cacheLatency(hit / 100, cacheMs, db);
  return (
    <View style={{ gap: 10 }}>
      <Stepper label="Aciertos de caché" value={hit} min={0} max={100} step={5} onChange={setHit} format={(v) => `${v} %`} />
      <Stepper label="Consulta a la base" value={db} min={5} max={300} step={5} onChange={setDb} format={(v) => `${v} ms`} />
      <Box>
        <Out label="Sin caché" value={`${db} ms`} />
        <Meter value={1} color={TONES.bad} />
        <Out label="Con caché (promedio)" value={`${round(avg)} ms`} tone="ok" />
        <Meter value={avg / (db + cacheMs)} color={TONES.ok} />
        <Out label="Consultas que llegan a la base" value={`${100 - hit} de cada 100`} tone="info" />
      </Box>
      <Small>Pasar de 90 % a 99 % de aciertos divide por 10 la carga de la base: por eso se cuida tanto qué entra a la caché.</Small>
    </View>
  );
}

const ALL_SERVERS = ['A', 'B', 'C', 'D', 'E'];
const KEYS = Array.from({ length: 48 }, (_, i) => `usuario:${i + 1}`);

export function RingWidget() {
  const pal = usePalette();
  const legible = useLegible();
  const [count, setCount] = useState(3);
  const [prev, setPrev] = useState<number | null>(null);
  const servers = ALL_SERVERS.slice(0, count);
  const assign = ringAssign(servers, KEYS);
  const change = (n: number) => {
    setPrev(count);
    setCount(n);
  };
  const before = prev === null ? null : ALL_SERVERS.slice(0, prev);
  const size = 200;
  const c = size / 2;
  const at = (deg: number, r: number) => ({ x: c + r * Math.sin((deg * Math.PI) / 180), y: c - r * Math.cos((deg * Math.PI) / 180) });
  return (
    <View style={{ gap: 10 }}>
      <Stepper label="Servidores" value={count} min={2} max={5} onChange={change} />
      <View style={{ alignItems: 'center' }}>
        <View style={{ width: size, height: size }}>
          <Svg width={size} height={size}>
            <Circle cx={c} cy={c} r={80} stroke={pal.line} strokeWidth={2} fill="none" />
            {KEYS.map((k) => {
              const p = at(ringPos(k), 80);
              return <Circle key={k} cx={p.x} cy={p.y} r={3.5} fill={SERIES[ALL_SERVERS.indexOf(assign[k]!)]} />;
            })}
          </Svg>
          {servers.map((s) => {
            const p = at(ringPos(`servidor-${s}`), 80);
            return (
              <View key={s} style={{ position: 'absolute', left: p.x - 13, top: p.y - 13, width: 26, height: 26, borderRadius: 13, backgroundColor: SERIES[ALL_SERVERS.indexOf(s)], alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: pal.bg }}>
                <T size={12} weight="bold" style={{ color: textOn(SERIES[ALL_SERVERS.indexOf(s)]!) }}>{s}</T>
              </View>
            );
          })}
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {servers.map((s) => (
          <T key={s} size={12} style={{ color: legible(SERIES[ALL_SERVERS.indexOf(s)]!) }}>{`${s}: ${KEYS.filter((k) => assign[k] === s).length} claves`}</T>
        ))}
      </View>
      {before ? (
        <Box>
          <Out label={`Al pasar de ${before.length} a ${count}, con el anillo`} value={`${moved(ringAssign(before, KEYS), assign)} de ${KEYS.length} se mueven`} tone="ok" />
          <Out label="Con «hash % servidores»" value={`${moved(modAssign(before, KEYS), modAssign(servers, KEYS))} de ${KEYS.length} se mueven`} tone="bad" />
        </Box>
      ) : (
        <Small>Agrega o quita un servidor y mira cuántas claves cambian de lugar.</Small>
      )}
      <Small>Con un solo punto por servidor el reparto queda disparejo; los sistemas reales ponen cada servidor muchas veces en el anillo.</Small>
    </View>
  );
}

export function BucketWidget() {
  const [cap, setCap] = useState(5);
  const [refill, setRefill] = useState(1);
  const [arrivals, setArrivals] = useState<number[]>([]);
  const start = useRef<number | null>(null);
  const now = () => {
    if (start.current === null) start.current = Date.now();
    return (Date.now() - start.current) / 1000;
  };
  const add = (n: number) => {
    const t = now();
    setArrivals((a) => [...a, ...Array.from({ length: n }, () => t)].slice(-60));
  };
  const reset = () => {
    start.current = null;
    setArrivals([]);
  };
  const res = tokenBucket(cap, refill, arrivals);
  const ok = res.filter((r) => r.ok).length;
  return (
    <View style={{ gap: 10 }}>
      <Stepper label="Capacidad (fichas)" value={cap} min={1} max={10} onChange={(v) => { setCap(v); reset(); }} />
      <Stepper label="Relleno por segundo" value={refill} min={1} max={5} onChange={(v) => { setRefill(v); reset(); }} />
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Pill small label="1 petición" onPress={() => add(1)} />
        <Pill small label="Ráfaga de 10" onPress={() => add(10)} />
        <Pill small icon="refresh" label="Reiniciar" onPress={reset} />
      </View>
      {res.length ? (
        <Box>
          <Out label="Pasaron" value={String(ok)} tone="ok" />
          <Out label="Rechazadas (429)" value={String(res.length - ok)} tone={res.length - ok ? 'bad' : undefined} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 3 }}>
            {res.slice(-30).map((r, i) => (
              <View key={i} style={{ width: 14, height: 14, borderRadius: 3, backgroundColor: r.ok ? TONES.ok : TONES.bad }} />
            ))}
          </View>
        </Box>
      ) : null}
      <Small>Toca «1 petición» despacio y nunca te frena; una ráfaga gasta las fichas y el resto recibe 429 hasta que se rellenan.</Small>
    </View>
  );
}

const BASE = [10, 12, 11, 13, 9, 10, 12, 11, 300, 14];

export function PercentilesWidget() {
  const pal = usePalette();
  const [values, setValues] = useState(BASE);
  const avg = values.reduce((a, b) => a + b, 0) / values.length;
  const sorted = [...values].sort((a, b) => a - b);
  const max = sorted[sorted.length - 1] ?? 1;
  const p90 = percentile(values, 90);
  const add = (ms: number, n = 1) => setValues((v) => [...v, ...Array.from({ length: n }, () => ms + Math.round(Math.random() * ms * 0.2))].slice(-200));
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 70, gap: 1 }} accessibilityLabel="Tiempos ordenados de menor a mayor">
        {sorted.map((v, i) => (
          <View key={i} style={{ flex: 1, height: Math.max(2, (v / max) * 70), backgroundColor: v > p90 ? TONES.bad : pal.ink, borderTopLeftRadius: 2, borderTopRightRadius: 2 }} />
        ))}
      </View>
      <Box>
        <Out label="Peticiones" value={String(values.length)} />
        <Out label="Promedio" value={`${round(avg)} ms`} />
        <Out label="p50 (mediana)" value={`${percentile(values, 50)} ms`} tone="ok" />
        <Out label="p95" value={`${percentile(values, 95)} ms`} tone="info" />
        <Out label="p99" value={`${percentile(values, 99)} ms`} tone="bad" />
      </Box>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Pill small label="+20 rápidas" onPress={() => add(10, 20)} />
        <Pill small label="+1 lenta (800 ms)" onPress={() => add(800)} />
        <Pill small icon="refresh" label="Volver" onPress={() => setValues(BASE)} />
      </View>
      <Small>Agrega rápidas: el promedio baja, pero el p99 sigue mostrando a los que esperan mucho.</Small>
    </View>
  );
}

const BYTES = [
  { key: 200, label: '200 B (texto)' },
  { key: 2000, label: '2 KB (registro)' },
  { key: 500_000, label: '500 KB (foto chica)' },
  { key: 3_000_000, label: '3 MB (foto)' },
];

export function CapacityWidget() {
  const [dauExp, setDauExp] = useState(6);
  const [perUser, setPerUser] = useState(10);
  const [peak, setPeak] = useState(3);
  const [writes, setWrites] = useState(10);
  const [bytes, setBytes] = useState(2000);
  const dau = 10 ** dauExp;
  const r = capacity(dau, perUser, peak, writes / 100, bytes);
  const servers = Math.max(2, Math.ceil(r.peakQps / 1000) + 1);
  return (
    <View style={{ gap: 10 }}>
      <Stepper label="Usuarios al día" value={dauExp} min={3} max={9} onChange={setDauExp} format={(v) => (v >= 6 ? `${10 ** (v - 6)} M` : `${10 ** (v - 3)} mil`)} />
      <Stepper label="Acciones por usuario" value={perUser} min={1} max={100} onChange={setPerUser} />
      <Stepper label="Punta / promedio" value={peak} min={1} max={10} onChange={setPeak} format={(v) => `×${v}`} />
      <Stepper label="Acciones que escriben" value={writes} min={0} max={100} step={5} onChange={setWrites} format={(v) => `${v} %`} />
      <Choice options={BYTES} value={bytes} onChange={setBytes} />
      <Box>
        <Out label="Consultas por segundo (promedio)" value={round(r.avgQps)} />
        <Out label="En la hora punta" value={round(r.peakQps)} tone="info" />
        <Out label="Escrituras al día" value={round(r.writesPerDay)} />
        <Out label="Almacenamiento al día" value={humanBytes(r.bytesPerDay)} />
        <Out label="Al año" value={humanBytes(r.bytesPerYear)} tone="bad" />
        <Out label="Servidores (1 000 consultas/s c/u + reserva)" value={String(servers)} tone="ok" />
      </Box>
      <Small>Lo que importa es el orden de magnitud: ¿decenas, miles o millones por segundo?</Small>
    </View>
  );
}
