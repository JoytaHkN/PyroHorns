/**
 * Escenas de inglés (método «escuchar y luego hablar», pedido del 2026-12-11): una conversación guiada con una misión. El personaje habla
 * primero (se escucha, el texto está oculto), tú contestas hablando, y la respuesta se califica con las palabras que se entendieron.
 * Puntos, nivel, racha, meta semanal y récord por escena: todo en el teléfono, sin cuentas.
 */
import { useEffect, useRef, useState } from 'react';
import { COLOR_ERROR } from '@/theme/tokens';
import { Pressable, View } from 'react-native';
import { TOPICS, type Scene } from '@/data/escenas';
import { WEEK_GOAL, judge, levelOf, recommended, sceneResult, shown, stepXp, streak, verdict, weekScenes, type Judged, type SceneRecord, type SceneResult, type StepResult } from '@/lib/escenas';
import { hear, sayIt, stopHearing, stopSaying } from '@/lib/idiomas-voz';
import { errorSummary } from '@/lib/log';
import { dayTitle } from '@/lib/note-tools';
import { useIdiomas } from '@/store/idiomas';
import { usePalette } from '@/theme/use-palette';
import { Glass } from './glass';
import { Chip, GlassInput, Pill } from './premium';
import { T } from './text';
import { Spinner } from './spinner';

const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);
const MAX_TRIES = 3;

function Bar({ value }: { value: number }) {
  const pal = usePalette();
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: pal.surface2, overflow: 'hidden' }}>
      <View style={{ width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`, height: 8, borderRadius: 4, backgroundColor: pal.ink }} />
    </View>
  );
}

/** Lista de escenas, con tu nivel, tu racha y tu meta de la semana. */
export function EnglishScenes() {
  const [scene, setScene] = useState<Scene | null>(null);
  const xp = useIdiomas((s) => s.xp);
  const activity = useIdiomas((s) => s.activity);
  const records = useIdiomas((s) => s.scenes);
  const interests = useIdiomas((s) => s.interests);
  const today = dayTitle(new Date());
  const level = levelOf(xp);
  const week = weekScenes(activity, today);
  const days = streak(activity, today);

  if (scene) return <Play key={scene.id} scene={scene} onClose={() => setScene(null)} />;

  return (
    <View style={{ gap: 10 }}>
      <Glass raised fire style={{ borderRadius: 24, padding: 16, gap: 8 }}>
        <T size={12} tone="muted">Tu progreso</T>
        <T size={22} weight="bold">{`Nivel ${level.level}`}</T>
        <Bar value={level.into / level.need} />
        <T size={12} tone="muted">{`${level.into} de ${level.need} puntos para el nivel ${level.level + 1} · ${xp} puntos en total`}</T>
        <T size={14}>{`🔥 Racha: ${days} ${days === 1 ? 'día' : 'días'} seguidos`}</T>
        <T size={14}>{`🎯 Meta de la semana: ${Math.min(week, WEEK_GOAL)} de ${WEEK_GOAL} escenas cumplidas${week >= WEEK_GOAL ? ' · ¡lograda!' : ''}`}</T>
      </Glass>
      <T size={13} tone="muted">Primero escuchas al personaje y después contestas hablando. Cumple la misión de cada escena y supera tu récord.</T>
      <T weight="semibold">¿Qué te interesa?</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {TOPICS.map((t) => (
          <Chip key={t.id} label={`${t.emoji} ${t.label}`} soft={!interests.includes(t.id)} onPress={() => useIdiomas.getState().toggleInterest(t.id)} />
        ))}
      </View>
      <T size={12} tone="muted">{interests.length ? 'Las escenas de tus temas salen primero.' : 'Elige temas y las escenas que van con ellos salen primero.'}</T>
      {recommended(interests, records).map((s) => {
        const r = records[s.id];
        return (
          <Pressable key={s.id} onPress={() => setScene(s)} accessibilityRole="button" accessibilityLabel={`${s.title}. ${s.mission}`}>
            <Glass style={{ borderRadius: 18, padding: 14, gap: 4 }}>
              <T size={16} weight="semibold">{`${s.emoji} ${s.title}`}</T>
              <T size={13}>{s.mission}</T>
              <T size={12} tone="muted">{`${s.level === 1 ? 'Fácil' : 'Medio'} · ${s.steps.length} pasos · ${r ? `${stars(r.stars)} · récord ${r.best} puntos` : 'sin jugar'}`}</T>
            </Glass>
          </Pressable>
        );
      })}
    </View>
  );
}

type Heard = Judged & { heard: string };
type Outcome = 'pending' | 'ok' | 'fail';

/** Una escena: presentación, los pasos de la conversación y el resultado. */
function Play({ scene, onClose }: { scene: Scene; onClose: () => void }) {
  const record = useIdiomas((s) => s.scenes[scene.id]);
  const [phase, setPhase] = useState<'intro' | 'step' | 'end'>('intro');
  const [at, setAt] = useState(0);
  const [results, setResults] = useState<StepResult[]>([]);
  const [final, setFinal] = useState<{ result: SceneResult; levelUp: boolean; previous: SceneRecord | undefined } | null>(null);
  // Lo de cada paso:
  const [tries, setTries] = useState(0);
  const [hint, setHint] = useState(false);
  const [peek, setPeek] = useState(false);
  const [showText, setShowText] = useState(false);
  const [showEs, setShowEs] = useState(false);
  const [showSay, setShowSay] = useState(false);
  const [feedback, setFeedback] = useState<Heard | null>(null);
  const [outcome, setOutcome] = useState<Outcome>('pending');
  const [typed, setTyped] = useState('');
  const [state, setState] = useState<'idle' | 'listening'>('idle');
  const [problem, setProblem] = useState('');
  const mic = useRef(false);
  const step = scene.steps[at]!;

  useEffect(
    () => () => {
      stopHearing();
      if (mic.current) void stopSaying();
    },
    [],
  );

  // Cada paso empieza con el personaje hablando. Si el teléfono no tiene la voz, se muestra el texto (sin restar puntos).
  useEffect(() => {
    if (phase !== 'step') return;
    setTries(0);
    setHint(false);
    setPeek(false);
    setShowText(false);
    setShowEs(false);
    setShowSay(false);
    setFeedback(null);
    setOutcome('pending');
    setTyped('');
    setProblem('');
    void hear(step.npc.text, 'en').then((missing) => {
      if (!missing) return;
      setShowText(true);
      setShowSay(true);
      setProblem(missing);
    });
  }, [phase, at, step]);

  const listen = (slow: boolean) => void hear(step.npc.text, 'en', slow).then((missing) => missing && setProblem(missing));
  const reveal = (what: 'text' | 'es' | 'say') => {
    setPeek(true);
    if (what === 'text') setShowText(true);
    if (what === 'es') setShowEs((v) => !v);
    if (what === 'say') setShowSay((v) => !v);
  };

  const submit = (heard: string) => {
    const j = judge(heard, step);
    const n = tries + 1;
    setTries(n);
    setFeedback({ ...j, heard });
    if (j.ok) setOutcome('ok');
    else if (n >= MAX_TRIES) setOutcome('fail');
  };

  const speak = async () => {
    if (outcome !== 'pending') return;
    if (state === 'listening') return void stopSaying();
    stopHearing();
    setProblem('');
    setState('listening');
    mic.current = true;
    try {
      const heard = (await sayIt('en')).trim();
      if (!heard) setProblem('No se escuchó nada: acércate al micrófono o escribe tu respuesta.');
      else submit(heard);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : errorSummary(e));
    } finally {
      mic.current = false;
      setState('idle');
    }
  };

  const next = () => {
    const list = [...results, { ok: outcome === 'ok', tries, hint, peek }];
    setResults(list);
    if (at + 1 < scene.steps.length) return setAt(at + 1);
    const result = sceneResult(list);
    const before = useIdiomas.getState().xp;
    const previous = useIdiomas.getState().scenes[scene.id];
    useIdiomas.getState().finishScene(scene.id, result);
    setFinal({ result, levelUp: levelOf(before + result.xp).level > levelOf(before).level, previous });
    setPhase('end');
  };

  const again = () => {
    setResults([]);
    setAt(0);
    setFinal(null);
    setPhase('intro');
  };

  const head = (
    <View style={{ flexDirection: 'row' }}>
      <Chip icon="back" label="Escenas" onPress={onClose} />
    </View>
  );

  if (phase === 'intro') {
    return (
      <View style={{ gap: 10 }}>
        {head}
        <Glass raised fire style={{ borderRadius: 22, padding: 16, gap: 8 }}>
          <T size={26}>{scene.emoji}</T>
          <T size={20} weight="bold">{scene.title}</T>
          <T size={12} tone="muted">{`Hablas con ${scene.who}.`}</T>
          <T weight="semibold">🎯 Tu misión</T>
          <T size={14}>{scene.mission}</T>
          {record ? <T size={12} tone="muted">{`Tu récord: ${record.best} puntos · ${stars(record.stars)}. ¿Lo superas?`}</T> : null}
        </Glass>
        <T weight="semibold">Palabras de esta escena</T>
        {scene.words.map((w) => (
          <Glass key={w.en} style={{ borderRadius: 14, padding: 10, gap: 2 }}>
            <T weight="semibold">{`${w.en} · ${w.es}`}</T>
            <T size={14} tone="ink">{`Léela así: ${w.say}`}</T>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
              <Chip label="🔊 Oír" onPress={() => void hear(w.en, 'en')} />
              <Chip label="🐢 Más lento" onPress={() => void hear(w.en, 'en', true)} />
            </View>
          </Glass>
        ))}
        <T size={12} tone="muted">Cómo funciona: el personaje habla y el texto queda oculto para que practiques escuchar. Si lo necesitas, míralo o pide una sugerencia: ganas menos puntos. Tienes 3 intentos por paso.</T>
        <View style={{ flexDirection: 'row' }}>
          <Pill primary label="Entrar a la escena" icon="spark" onPress={() => setPhase('step')} />
        </View>
      </View>
    );
  }

  if (phase === 'end' && final) {
    const { result, levelUp, previous } = final;
    return (
      <View style={{ gap: 10 }}>
        {head}
        <Glass raised fire style={{ borderRadius: 22, padding: 16, gap: 8 }}>
          <T size={26}>{result.mission ? '🏆' : '💪'}</T>
          <T size={20} weight="bold">{result.mission ? '¡Misión cumplida!' : 'Casi lo logras'}</T>
          <T size={22}>{stars(result.stars)}</T>
          <T size={14}>{`+${result.xp} puntos`}</T>
          <T size={13}>{verdict(result, previous)}</T>
          {levelUp ? <T weight="semibold">{`⬆️ ¡Subiste al nivel ${levelOf(useIdiomas.getState().xp).level}!`}</T> : null}
        </Glass>
        <T weight="semibold">Lo que dijiste en cada paso</T>
        {scene.steps.map((st, i) => (
          <T key={i} size={13}>{`${results[i]?.ok ? '✓' : '✗'} ${shown(st.answers[0]!.text)} — ${st.answers[0]!.es}`}</T>
        ))}
        <T size={13}>{shown(scene.closing.text)}</T>
        <T size={12} tone="muted">{scene.closing.es}</T>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pill primary label={result.mission ? 'Jugar otra vez' : 'Intentar de nuevo'} icon="refresh" onPress={again} />
          <Pill label="Otras escenas" onPress={onClose} />
        </View>
      </View>
    );
  }

  const suggestions = step.answers.slice(0, 2);
  const isLast = at + 1 >= scene.steps.length;

  return (
    <View style={{ gap: 10 }}>
      {head}
      <T size={12} tone="muted">{`${scene.emoji} ${scene.title} · paso ${at + 1} de ${scene.steps.length} · 🎯 ${scene.mission}`}</T>
      <Glass raised style={{ borderRadius: 22, padding: 16, gap: 10 }}>
        <T size={12} tone="muted">{`Habla ${scene.who}:`}</T>
        {showText ? <T size={20} weight="semibold" selectable>{shown(step.npc.text)}</T> : <T size={20} tone="muted">🔊 Escucha…  ·  ·  ·</T>}
        {showEs ? <T size={13} tone="muted">{step.npc.es}</T> : null}
        {showSay ? <T size={15} weight="bold" tone="ink" selectable>{`Léela así: ${step.npc.say}`}</T> : null}
        {showSay ? <T size={11} tone="muted">↗ sube el tono al final · ↘ baja el tono al final</T> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Chip label="🔊 Escuchar" onPress={() => listen(false)} />
          <Chip label="🐢 Más lento" onPress={() => listen(true)} />
          {showText ? null : <Chip label="👁 Ver texto" soft onPress={() => reveal('text')} />}
          <Chip label="🌐 Traducir" soft onPress={() => reveal('es')} />
          <Chip label="🗣 Cómo se lee" soft onPress={() => reveal('say')} />
        </View>
      </Glass>

      {outcome === 'pending' ? (
        <>
          <T weight="semibold">Tu turno</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Pill primary label={state === 'listening' ? '■ Terminar' : '🎤 Responder'} onPress={() => void speak()} />
            <Pill label="💡 Sugerencias" onPress={() => setHint(true)} />
          </View>
          {hint
            ? suggestions.map((a) => (
                <Glass key={a.text} style={{ borderRadius: 14, padding: 10, gap: 2 }}>
                  <T size={15} weight="semibold" selectable>{shown(a.text)}</T>
                  <T size={12} tone="muted">{a.es}</T>
                  <T size={14} tone="ink" selectable>{`Léela así: ${a.say}`}</T>
                  <View style={{ flexDirection: 'row', marginTop: 4 }}>
                    <Chip label="🔊 Oír" onPress={() => void hear(shown(a.text), 'en')} />
                  </View>
                </Glass>
              ))
            : null}
          <GlassInput value={typed} onChangeText={setTyped} onSubmitEditing={() => typed.trim() && submit(typed)} placeholder="…o escribe tu respuesta en inglés" autoCapitalize="none" accessibilityLabel="Escribir la respuesta" />
          {typed.trim() ? <View style={{ flexDirection: 'row' }}><Pill label="Enviar" onPress={() => submit(typed)} /></View> : null}
        </>
      ) : null}

      {state === 'listening' ? <Spinner /> : null}
      {problem ? <T size={12} tone="muted">{problem}</T> : null}

      {feedback ? (
        <Glass style={{ borderRadius: 16, padding: 12, gap: 6 }}>
          <T weight="semibold">
            {outcome === 'ok'
              ? `✓ ¡Bien! +${stepXp({ ok: true, tries, hint, peek })} puntos`
              : outcome === 'fail'
                ? 'No salió esta vez'
                : `Casi. Intento ${tries} de ${MAX_TRIES}: dilo otra vez`}
          </T>
          <T size={13}>
            {feedback.scored.words.map((w, i) => (
              <T key={i} size={13} weight={w.ok ? 'regular' : 'semibold'} style={w.ok ? undefined : { color: COLOR_ERROR }}>{`${w.word} `}</T>
            ))}
          </T>
          <T size={12} tone="muted">{`Se entendió: «${feedback.heard}»`}</T>
          {outcome === 'fail' ? (
            <>
              <T size={13}>{`Se podía decir: ${shown(step.answers[feedback.index]!.text)}`}</T>
              <T size={12} tone="muted">{step.answers[feedback.index]!.es}</T>
              <T size={14} tone="ink">{`Léela así: ${step.answers[feedback.index]!.say}`}</T>
            </>
          ) : null}
          <T size={11} tone="muted">La nota la pone un reconocedor de voz, no una persona: sirve de guía.</T>
        </Glass>
      ) : null}

      {outcome !== 'pending' ? (
        <View style={{ flexDirection: 'row' }}>
          <Pill primary label={isLast ? 'Terminar la escena' : 'Siguiente'} onPress={next} />
        </View>
      ) : null}
    </View>
  );
}
