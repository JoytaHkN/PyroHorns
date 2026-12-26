/**
 * Una lección de «Aprender informática»: el diagrama se recorre paso a paso (a mano o solo), y debajo están el simulador, las
 * preguntas de repaso y la práctica en el Debian de la app. «Preguntar a PyroHorns» deja la duda escrita en el chat sin enviarla.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { AppState, Pressable, ScrollView, View } from 'react-native';
import { Diagram } from '@/components/aprender/diagram';
import { QuizBlock } from '@/components/aprender/quiz';
import { WIDGETS } from '@/components/aprender/widgets';
import { Glass } from '@/components/glass';
import { SectionLabel } from '@/components/list';
import { Markdown } from '@/components/markdown';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { lessonById, lessonKey } from '@/data/aprender';
import { autoDelay, practiceText } from '@/lib/aprender/leccion';
import { useAprender } from '@/store/aprender';
import { useIncoming } from '@/store/incoming';
import { usePalette } from '@/theme/use-palette';

export default function AprenderLeccion() {
  const pal = usePalette();
  const { c, l } = useLocalSearchParams<{ c?: string; l?: string }>();
  const found = lessonById(c ?? '', l ?? '');
  const key = found ? lessonKey(found.course.id, found.lesson.id) : '';
  const saved = useAprender((s) => (key ? s.lessons[key] : undefined));
  const [step, setStep] = useState(() => (saved && !saved.done ? Math.min(saved.step, (found?.lesson.steps.length ?? 1) - 1) : 0));
  const [auto, setAuto] = useState(false);
  const [answer, setAnswer] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    if (key) useAprender.getState().setStep(key, step);
  }, [key, step]);

  // Al cambiar de lección (botón «Siguiente lección») se empieza desde arriba.
  useEffect(() => {
    const p = key ? useAprender.getState().lessons[key] : undefined;
    setStep(p && !p.done ? p.step : 0);
    setAuto(false);
    setAnswer(false);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [key]);

  // Modo automático: avanza solo, se detiene en el último paso y al salir de la app.
  useEffect(() => {
    if (!auto || !found) return;
    if (step >= found.lesson.steps.length - 1) {
      setAuto(false);
      return;
    }
    const t = setTimeout(() => setStep((s) => s + 1), autoDelay(found.lesson, step));
    const sub = AppState.addEventListener('change', (st) => st !== 'active' && setAuto(false));
    return () => {
      clearTimeout(t);
      sub.remove();
    };
  }, [auto, step, found]);

  if (!found) {
    return (
      <Screen>
        <BackHeader title="Lección" />
        <View style={{ padding: 16, gap: 12 }}>
          <T tone="muted">No se encontró la lección.</T>
          <Pill small label="Ver los cursos" onPress={() => router.replace('/aprender')} />
        </View>
      </Screen>
    );
  }

  const { course, lesson, index } = found;
  const total = lesson.steps.length;
  const current = lesson.steps[Math.min(step, total - 1)]!;
  const next = course.lessons[index + 1];
  const widget = lesson.widget ? WIDGETS[lesson.widget] : null;
  const ask = () => {
    useIncoming.getState().setDraft(
      `Estoy aprendiendo «${course.title}», lección «${lesson.title}». En este paso dice: «${current.text.replace(/\*\*/g, '')}». ` +
        'Explícamelo con otro ejemplo, simple y paso a paso, y al final hazme una pregunta para comprobar que entendí.',
    );
    router.navigate('/chat');
  };

  return (
    <Screen keyboard>
      <BackHeader title={lesson.title} subtitle={`${course.emoji} ${course.title} · lección ${index + 1} de ${course.lessons.length}`} />
      <ScrollView ref={scroll} contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        <Glass raised style={{ borderRadius: 22, padding: 12, gap: 12 }}>
          <Diagram lesson={lesson} step={step} />
          <View style={{ flexDirection: 'row', gap: 4, justifyContent: 'center' }} accessibilityLabel={`Paso ${step + 1} de ${total}`}>
            {lesson.steps.map((_, i) => (
              <Pressable key={i} onPress={() => setStep(i)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Ir al paso ${i + 1}`}>
                <View style={{ width: i === step ? 18 : 7, height: 7, borderRadius: 4, backgroundColor: i <= step ? pal.ink : pal.line }} />
              </Pressable>
            ))}
          </View>
          <View style={{ minHeight: 84 }} accessibilityLiveRegion="polite">
            <T size={11} tone="muted">{`Paso ${step + 1} de ${total}`}</T>
            <Markdown text={current.text} />
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Pill small label="‹ Anterior" disabled={step === 0} onPress={() => { setAuto(false); setStep(step - 1); }} />
            </View>
            <Pill small label={auto ? '⏸' : '▶ Solo'} onPress={() => setAuto(!auto)} disabled={step >= total - 1 && !auto} />
            <View style={{ flex: 1 }}>
              <Pill small primary={step < total - 1} label="Siguiente ›" disabled={step >= total - 1} onPress={() => { setAuto(false); setStep(step + 1); }} />
            </View>
          </View>
          <Pill small icon="chat" label="Preguntar a PyroHorns sobre este paso" onPress={ask} />
        </Glass>

        {widget ? (
          <>
            <SectionLabel>{`🧪 Pruébalo tú: ${widget.title}`}</SectionLabel>
            <Glass style={{ borderRadius: 18, padding: 14 }}>
              <widget.Component />
            </Glass>
          </>
        ) : null}

        {lesson.quiz?.length ? (
          <>
            <SectionLabel>❓ Repaso</SectionLabel>
            <Glass style={{ borderRadius: 18, padding: 14 }}>
              <QuizBlock items={lesson.quiz} onDone={(n) => useAprender.getState().finish(key, n)} />
            </Glass>
          </>
        ) : null}

        {lesson.practice ? (
          <>
            <SectionLabel>💻 Práctica en la terminal</SectionLabel>
            <Glass style={{ borderRadius: 18, padding: 14, gap: 10 }}>
              <Markdown text={practiceText(lesson.practice)} />
              <Pressable onPress={() => setAnswer(!answer)} accessibilityRole="button">
                <T size={13} weight={answer ? 'regular' : 'semibold'} style={{ color: answer ? pal.text : pal.ink }}>{answer ? lesson.practice.answer : 'Ver respuesta'}</T>
              </Pressable>
              <T size={11} tone="muted">Usa «Enviar a la terminal» del bloque de código (necesita Debian instalado en Linux).</T>
            </Glass>
          </>
        ) : null}

        <View style={{ gap: 8, marginTop: 4 }}>
          {saved?.done ? <T size={12} tone="muted" style={{ textAlign: 'center' }}>{`✓ Lección terminada${lesson.quiz?.length ? ` · ${saved.quiz} de ${lesson.quiz.length} en el repaso` : ''}`}</T> : <Pill small label="Marcar como terminada" onPress={() => useAprender.getState().finish(key, 0)} />}
          {next ? (
            <Pill primary icon="spark" label={`Siguiente lección: ${next.title}`} onPress={() => router.setParams({ c: course.id, l: next.id })} />
          ) : (
            <Pill primary label="Curso completo · volver" onPress={() => router.navigate({ pathname: '/aprender-curso', params: { c: course.id } })} />
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}
