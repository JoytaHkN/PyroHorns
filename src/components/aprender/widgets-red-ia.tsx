/** Simuladores de redes e IA: subredes, tokens, temperatura y similitud. */
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Pill } from '@/components/premium';
import { T } from '@/components/text';
import { cosine, sample, softmax, subnet, tokenize, words } from '@/lib/aprender/simuladores';
import { usePalette } from '@/theme/use-palette';
import { Box, Choice, Field, Meter, Out, SERIES, Small, Stepper, TONES, useLegible } from './ui';

export function SubnetWidget() {
  const legible = useLegible();
  const [ip, setIp] = useState('192.168.1.130');
  const [prefix, setPrefix] = useState(26);
  const r = subnet(`${ip}/${prefix}`);
  return (
    <View style={{ gap: 10 }}>
      <Field label="Dirección IP" value={ip} onChangeText={setIp} keyboardType="numbers-and-punctuation" mono />
      <Stepper label="Prefijo (bits de red)" value={prefix} min={8} max={32} onChange={setPrefix} format={(v) => `/${v}`} />
      {r ? (
        <Box>
          <Out label="Máscara" value={r.mask} />
          <T size={10} weight="mono" tone="muted" style={{ textAlign: 'right' }}>{r.maskBinary}</T>
          <Out label="Red" value={r.network} tone="info" />
          <Out label="Primer equipo" value={r.first} />
          <Out label="Último equipo" value={r.last} />
          <Out label="Difusión" value={r.broadcast} />
          <Out label="Equipos que caben" value={r.hosts.toLocaleString('es-CL')} tone="ok" />
          <Out label="Tipo" value={r.private ? 'Privada (no sale tal cual a internet)' : 'Pública'} mono={false} />
        </Box>
      ) : (
        <T size={13} style={{ color: legible(TONES.bad) }}>Escribe una IP válida, como 10.0.0.25.</T>
      )}
      <Small>Cada bit menos de prefijo duplica la cantidad de equipos.</Small>
    </View>
  );
}

export function TokensWidget() {
  const pal = usePalette();
  const [text, setText] = useState('La criptografía protege tus mensajes en internet.');
  const toks = useMemo(() => tokenize(text), [text]);
  return (
    <View style={{ gap: 10 }}>
      <Field label="Escribe algo" value={text} onChangeText={setText} multiline />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 2 }}>
        {toks.map((t, i) => (
          <View key={i} style={{ borderRadius: 4, paddingHorizontal: 2, backgroundColor: `${SERIES[i % SERIES.length]}33`, borderBottomWidth: 2, borderBottomColor: SERIES[i % SERIES.length] }}>
            <T size={13} weight="mono" style={{ color: pal.text }}>{t.replace(/ /g, '·')}</T>
          </View>
        ))}
      </View>
      <Out label="Caracteres" value={String(text.length)} />
      <Out label="Tokens (aproximado)" value={String(toks.length)} tone="info" />
      <Out label="Caracteres por token" value={toks.length ? (text.length / toks.length).toFixed(1).replace('.', ',') : '0'} />
      <Small>Es una aproximación para ver la idea: cada modelo tiene su propio vocabulario. El «·» marca un espacio pegado al token.</Small>
    </View>
  );
}

const CANDIDATES = [
  { w: 'despejado', l: 2.0 },
  { w: 'nublado', l: 1.6 },
  { w: 'azul', l: 1.1 },
  { w: 'gris', l: 0.6 },
  { w: 'verde', l: -2.5 },
];

export function TemperatureWidget() {
  const [temp, setTemp] = useState(10);
  const [picks, setPicks] = useState<number[]>([]);
  const probs = softmax(CANDIDATES.map((c) => c.l), temp / 10);
  const pick = (n: number) => setPicks((prev) => [...Array.from({ length: n }, () => sample(probs, Math.random())), ...prev].slice(0, 40));
  return (
    <View style={{ gap: 10 }}>
      <T size={14} weight="semibold">«El cielo está …»</T>
      <Stepper label="Temperatura" value={temp} min={1} max={25} onChange={(v) => { setTemp(v); setPicks([]); }} format={(v) => (v / 10).toFixed(1).replace('.', ',')} />
      {CANDIDATES.map((c, i) => (
        <View key={c.w} style={{ gap: 3 }}>
          <View style={{ flexDirection: 'row' }}>
            <T size={12} style={{ flex: 1 }}>{c.w}</T>
            <T size={12} weight="mono">{`${(probs[i]! * 100).toFixed(1).replace('.', ',')} %`}</T>
            <T size={12} weight="mono" tone="muted" style={{ width: 40, textAlign: 'right' }}>{`×${picks.filter((p) => p === i).length}`}</T>
          </View>
          <Meter value={probs[i]!} color={SERIES[i]} />
        </View>
      ))}
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Pill small label="Elegir 1" onPress={() => pick(1)} />
        <Pill small label="Elegir 20" onPress={() => pick(20)} />
      </View>
      {picks.length ? <T size={12} tone="muted">{picks.slice(0, 12).map((p) => CANDIDATES[p]!.w).join(' · ')}</T> : null}
      <Small>Con temperatura baja casi siempre sale «despejado»; súbela y verás aparecer hasta «verde».</Small>
    </View>
  );
}

const EXAMPLES: [string, string][] = [
  ['el gato duerme en el sofá', 'un gato duerme en la cama'],
  ['me compré un auto rojo', 'me compré un coche rojo'],
  ['la bolsa subió hoy', 'mañana llueve en Santiago'],
];

export function SimilarityWidget() {
  const [a, setA] = useState(EXAMPLES[0]![0]);
  const [b, setB] = useState(EXAMPLES[0]![1]);
  const score = cosine(a, b);
  const shared = [...new Set(words(a))].filter((w) => words(b).includes(w));
  return (
    <View style={{ gap: 10 }}>
      <Choice options={EXAMPLES.map((_, i) => ({ key: i, label: `Ejemplo ${i + 1}` }))} value={EXAMPLES.findIndex((e) => e[0] === a && e[1] === b)} onChange={(i) => { setA(EXAMPLES[i]![0]); setB(EXAMPLES[i]![1]); }} />
      <Field label="Texto A" value={a} onChangeText={setA} />
      <Field label="Texto B" value={b} onChangeText={setB} />
      <Out label="Similitud (bolsa de palabras)" value={`${Math.round(score * 100)} %`} tone={score > 0.5 ? 'ok' : 'info'} />
      <Meter value={score} />
      <Out label="Palabras en común" value={shared.join(', ') || 'ninguna'} mono={false} />
      <Small>Esto solo cuenta palabras iguales: «auto» y «coche» le parecen distintas. Un embedding real las pondría casi juntas, porque aprendió que significan lo mismo.</Small>
    </View>
  );
}
