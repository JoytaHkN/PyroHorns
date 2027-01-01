/** Rutina de 30 minutos y reglas de palabras (inglés): se lee cómo suena y el micrófono califica; sin audios. */
import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, TextInput, View } from 'react-native';
import { COGNATE_RULES, SITUATIONS } from '@/data/ingles';
import { shortAnswer } from '@/lib/engine';
import { sayIt, stopSaying } from '@/lib/idiomas-voz';
import { errorSummary } from '@/lib/log';
import { dayTitle } from '@/lib/note-tools';
import { FOUR_THREE_TWO, STEPS, STEP_SECONDS, clock, correction, dictionaryUrl, firstLine, fixMessages, talkMessages, type Turn } from '@/lib/rutina';
import { useIdiomas, type RoutineWord } from '@/store/idiomas';
import { usePalette } from '@/theme/use-palette';
import { Glass } from './glass';
import { SayPanel } from './say-panel';
import { T } from './text';
import { Spinner } from './spinner';

function Button({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  const pal = usePalette();
  return (
    <Pressable hitSlop={8} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={{ borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: on ? pal.ink : pal.surface2 }}>
      <T size={13} weight="semibold" style={on ? { color: pal.bg } : undefined}>{label}</T>
    </Pressable>
  );
}

function Field({ value, onChange, placeholder, onSubmit }: { value: string; onChange: (text: string) => void; placeholder: string; onSubmit?: () => void }) {
  const pal = usePalette();
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      onSubmitEditing={onSubmit}
      placeholder={placeholder}
      placeholderTextColor={pal.muted}
      accessibilityLabel={placeholder}
      autoCapitalize="none"
      style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, color: pal.text }}
    />
  );
}

/** Diez minutos por paso; al llegar a cero lo marca como hecho. */
function Timer({ onDone, seconds = STEP_SECONDS }: { onDone?: () => void; seconds?: number }) {
  const [end, setEnd] = useState<number | null>(null);
  const [left, setLeft] = useState(seconds);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (end === null) return;
    const t = setInterval(() => {
      const rest = Math.max(0, Math.round((end - Date.now()) / 1000));
      setLeft(rest);
      if (rest > 0) return;
      setEnd(null);
      done.current?.();
    }, 500);
    return () => clearInterval(t);
  }, [end]);
  const toggle = () => {
    if (end !== null) return setEnd(null);
    const from = left || seconds;
    setLeft(from);
    setEnd(Date.now() + from * 1000);
  };
  return <Button label={end !== null ? `⏸ ${clock(left)}` : left === seconds ? `⏱ Empezar ${seconds / 60} min` : left ? `▶ Seguir ${clock(left)}` : `↺ Otros ${seconds / 60} min`} on={end !== null} onPress={toggle} />;
}

function Sentence({ item }: { item: RoutineWord }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const review = async () => {
    setBusy(true);
    setProblem('');
    try {
      const raw = await shortAnswer(fixMessages(item.sentence), 80, undefined, true);
      if (raw === null) return setProblem('Elige un modelo local en el chat para que revise.');
      useIdiomas.getState().setSentence(item.word, { fixed: correction(item.sentence, raw) });
    } catch (e) {
      setProblem(errorSummary(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T weight="semibold">{item.word}</T>
        <Pressable onPress={() => useIdiomas.getState().removeWord(item.word)} accessibilityRole="button" accessibilityLabel={`Quitar ${item.word}`} hitSlop={10}>
          <T size={13} tone="muted">✕</T>
        </Pressable>
      </View>
      <Field value={item.sentence} onChange={(sentence) => useIdiomas.getState().setSentence(item.word, { sentence, fixed: undefined })} placeholder={`Una oración con «${item.word}»`} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <Button label="Significado ↗" onPress={() => void Linking.openURL(dictionaryUrl(item.word))} />
        {busy ? <Spinner /> : item.sentence.trim() ? <Button label="Revisar" onPress={() => void review()} /> : null}
      </View>
      {problem ? <T size={12} tone="muted">{problem}</T> : null}
      {item.fixed === null ? <T size={13}>El modelo no encontró errores.</T> : null}
      {item.fixed ? (
        <View style={{ gap: 6 }}>
          <T size={13} selectable>{`Mejor así: ${item.fixed}`}</T>
          <View style={{ flexDirection: 'row' }}><Button label="Usar esta" onPress={() => useIdiomas.getState().setSentence(item.word, { sentence: item.fixed!, fixed: undefined })} /></View>
        </View>
      ) : null}
    </View>
  );
}

/** Conversación de situación: contestas hablando en inglés y el modelo local responde y corrige. */
function Talk({ words }: { words: string[] }) {
  const [place, setPlace] = useState<(typeof SITUATIONS)[number] | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [state, setState] = useState<'idle' | 'listening' | 'thinking'>('idle');
  const [problem, setProblem] = useState('');
  const mic = useRef(false);
  useEffect(() => () => {
    if (mic.current) void stopSaying();
  }, []);

  const answer = async () => {
    if (!place || state === 'thinking') return;
    if (state === 'listening') return void stopSaying();
    setProblem('');
    setState('listening');
    mic.current = true;
    try {
      const said = (await sayIt('en')).trim();
      mic.current = false;
      if (!said) return setProblem('No se escuchó nada: acércate al micrófono.');
      setState('thinking');
      const reply = await shortAnswer(talkMessages(place.role, place.opener, words, turns, said), 80, undefined, true);
      if (reply === null) return setProblem('Elige un modelo local en el chat para conversar.');
      // Dos llamadas cortas: un modelo pequeño no contesta y corrige bien a la vez.
      const fixed = correction(said, (await shortAnswer(fixMessages(said), 80, undefined, true)) ?? '');
      setTurns((list) => [...list, { me: said, reply: firstLine(reply), fixed }]);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : errorSummary(e));
    } finally {
      mic.current = false;
      setState('idle');
    }
  };

  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {SITUATIONS.map((s) => (
          <Button key={s.id} label={s.label} on={place?.id === s.id} onPress={() => { if (state !== 'idle') return; setPlace(s); setTurns([]); setProblem(''); }} />
        ))}
      </View>
      {place ? (
        <>
          <T size={14} weight="semibold" selectable>{place.opener}</T>
          <T size={12} tone="muted">{place.openerEs}</T>
          {turns.map((t, i) => (
            <View key={i} style={{ gap: 4 }}>
              <T size={13} tone="muted">{`Se entendió: «${t.me}»`}</T>
              <T size={13} selectable>{t.fixed ? `Mejor así: ${t.fixed}` : 'Sin errores que el modelo vea.'}</T>
              <T size={14} weight="semibold" selectable>{t.reply}</T>
            </View>
          ))}
          {state === 'thinking' ? <Spinner /> : <View style={{ flexDirection: 'row' }}><Button label={state === 'listening' ? '■ Terminar' : '🎤 Contestar en inglés'} on onPress={() => void answer()} /></View>}
          {problem ? <T size={12} tone="muted">{problem}</T> : null}
        </>
      ) : null}
    </View>
  );
}

export function EnglishRoutine() {
  const words = useIdiomas((s) => s.words);
  const steps = useIdiomas((s) => s.steps);
  const [word, setWord] = useState('');
  const day = dayTitle(new Date());
  const done = steps[day] ?? [];
  const finish = (step: number) => {
    if (!(useIdiomas.getState().steps[day] ?? []).includes(step)) useIdiomas.getState().toggleStep(day, step);
  };
  const add = () => {
    useIdiomas.getState().addWord(word.trim());
    setWord('');
  };
  const sentences = words.filter((w) => w.sentence.trim());

  return (
    <View style={{ gap: 10 }}>
      <T size={13} tone="muted">{`30 minutos cada día, al despertar o antes de dormir. Hoy llevas ${done.length} de 3.`}</T>
      {STEPS.map((step, i) => (
        <Glass key={step.title} style={{ borderRadius: 18, padding: 14, gap: 10 }}>
          <T weight="semibold">{`${done.includes(i) ? '✓ ' : ''}${step.title}`}</T>
          <T size={13}>{step.how}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Timer onDone={() => finish(i)} />
            <Button label={done.includes(i) ? 'Hecho ✓' : 'Marcar hecho'} onPress={() => useIdiomas.getState().toggleStep(day, i)} />
          </View>
          {i === 0 ? (
            <>
              <Field value={word} onChange={setWord} onSubmit={add} placeholder="Palabra que no entendí" />
              <View style={{ flexDirection: 'row' }}><Button label="Anotar" on={!!word.trim()} onPress={add} /></View>
              {words.length ? <T size={13}>{words.map((w) => w.word).join(' · ')}</T> : null}
            </>
          ) : null}
          {i === 1 ? (words.length ? words.map((w) => <Sentence key={w.word} item={w} />) : <T size={12} tone="muted">Primero anota palabras en el paso 1.</T>) : null}
          {i === 2 ? (
            <>
              {sentences.map((w) => (
                <View key={w.word} style={{ gap: 4 }}>
                  <T size={14} selectable>{w.sentence}</T>
                  <SayPanel lang="en" target={w.sentence} />
                </View>
              ))}
              <T weight="semibold">Soltar la lengua (4/3/2)</T>
              <T size={13}>Cuenta en voz alta algo de tu día, en inglés, en 4 minutos. Repítelo en 3 y después en 2, sin parar a corregirte.</T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {FOUR_THREE_TWO.map((s) => (
                  <Timer key={s} seconds={s} />
                ))}
              </View>
              <T weight="semibold">Conversación</T>
              <Talk words={words.map((w) => w.word)} />
              <T size={11} tone="muted">El modelo corrige la gramática de lo que el micrófono entendió; no oye tu voz. La pronunciación se califica en tus oraciones, arriba. Un modelo pequeño puede equivocarse.</T>
            </>
          ) : null}
        </Glass>
      ))}
    </View>
  );
}

export function EnglishRules() {
  return (
    <View style={{ gap: 10 }}>
      <T size={13} tone="muted">Muchas palabras ya las sabes: cambia la terminación. Lee cómo suena, dilo y el micrófono lo califica.</T>
      {COGNATE_RULES.map((rule) => (
        <Glass key={rule.from} style={{ borderRadius: 18, padding: 14, gap: 10 }}>
          <T size={18} weight="semibold">{`${rule.from} → ${rule.to}`}</T>
          <T size={13}>{`La terminación suena ${rule.say}`}</T>
          {rule.examples.map((x) => (
            <View key={x.en} style={{ gap: 4 }}>
              <T size={14} selectable>{`${x.es} → ${x.en}`}</T>
              <T size={14} weight="semibold" selectable>{`Léelo así: ${x.figurada}`}</T>
              <SayPanel lang="en" target={x.en} />
            </View>
          ))}
          <T size={12} tone="muted">{rule.traps}</T>
        </Glass>
      ))}
    </View>
  );
}
