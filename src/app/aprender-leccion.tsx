/**
 * Una lección de «Aprender informática»: el diagrama se recorre paso a paso (a mano o solo), y debajo están el simulador, las
 * preguntas de repaso y la práctica en el Debian de la app. «Preguntar a PyroHorns» deja la duda escrita en el chat sin enviarla.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { AppState, Pressable, ScrollView, View } from 'react-native';
import { Diagram } from '@/components/aprender/diagram';
import { QuizBlock } from '@/components/aprender/quiz';
import { Simulador3D } from '@/components/aprender/simulador-3d';
import { VideoSheet } from '@/components/video/video-sheet';
import { WIDGETS } from '@/components/aprender/widgets';
import { Glass } from '@/components/glass';
import { SectionLabel } from '@/components/list';
import { Markdown } from '@/components/markdown';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { lessonById, lessonKey } from '@/data/aprender';
import { autoDelay, initialStep, practiceText } from '@/lib/aprender/leccion';
import type { Course, VLesson } from '@/lib/aprender/tipos';
import { diagramaDe, guionDeVideo } from '@/lib/aprender/video';
import { VIDEO_DIR } from '@/lib/video/exportar';
import { useAprender } from '@/store/aprender';
import { useIncoming } from '@/store/incoming';
import { usePalette } from '@/theme/use-palette';

export default function AprenderLeccion() {
  const { c, l } = useLocalSearchParams<{ c?: string; l?: string }>();
  const found = lessonById(c ?? '', l ?? '');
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
  // Una lección nueva («Siguiente lección» cambia los parámetros en la misma pantalla) se monta desde cero: paso, repaso, simulador
  // y desplazamiento no se arrastran de la anterior.
  return <Player key={lessonKey(found.course.id, found.lesson.id)} course={found.course} lesson={found.lesson} index={found.index} />;
}

function Player({ course, lesson, index }: { course: Course; lesson: VLesson; index: number }) {
  const pal = usePalette();
  const key = lessonKey(course.id, lesson.id);
  const saved = useAprender((s) => s.lessons[key]);
  const [step, setStep] = useState(() => initialStep(useAprender.getState().lessons[key], lesson.steps.length));
  const [auto, setAuto] = useState(false);
  const [answer, setAnswer] = useState(false);
  // P096: el video de la lección (se arma solo con lo que ya tiene la lección).
  const [video, setVideo] = useState(false);
  const datosVideo = useMemo(() => ({ guion: guionDeVideo(lesson, course.title), diagrama: diagramaDe(lesson), titulo: lesson.title, nombre: `${course.title} - ${lesson.title}`, carpeta: VIDEO_DIR, galeria: 'Aprender' }), [lesson, course.title]);

  useEffect(() => {
    useAprender.getState().setStep(key, step);
  }, [key, step]);

  // Modo automático: avanza solo, se detiene en el último paso y al salir de la app.
  useEffect(() => {
    if (!auto) return;
    if (step >= lesson.steps.length - 1) {
      setAuto(false);
      return;
    }
    const t = setTimeout(() => setStep((s) => s + 1), autoDelay(lesson, step));
    const sub = AppState.addEventListener('change', (st) => st !== 'active' && setAuto(false));
    return () => {
      clearTimeout(t);
      sub.remove();
    };
  }, [auto, step, lesson]);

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
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        <Glass raised style={{ borderRadius: 22, padding: 10, gap: 10 }}>
          <Diagram lesson={lesson} step={step} />
          {/* P054: más compacto: el paso, su avance y «Preguntar» en una fila; los controles en otra. */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, backgroundColor: pal.surface2 }}>
              <T size={11} weight="semibold" maxFontSizeMultiplier={1.2}>{`Paso ${step + 1} de ${total}`}</T>
            </View>
            <View style={{ flex: 1, flexDirection: 'row', gap: 4, flexWrap: 'wrap' }} accessibilityLabel={`Paso ${step + 1} de ${total}`}>
              {lesson.steps.map((_, i) => (
                <Pressable key={i} onPress={() => setStep(i)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Ir al paso ${i + 1}`}>
                  <View style={{ width: i === step ? 18 : 7, height: 7, borderRadius: 4, backgroundColor: i <= step ? pal.ink : pal.line }} />
                </Pressable>
              ))}
            </View>
            <Pressable onPress={ask} accessibilityRole="button" accessibilityLabel="Preguntar a PyroHorns sobre este paso" hitSlop={8} style={({ pressed }) => ({ borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: pal.line, opacity: pressed ? 0.6 : 1 })}>
              <T size={12} weight="semibold" maxFontSizeMultiplier={1.2}>💬 Preguntar</T>
            </Pressable>
          </View>
          <View style={{ minHeight: 72 }} accessibilityLiveRegion="polite">
            <Markdown text={current.text} />
          </View>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Pill small label="‹ Atrás" disabled={step === 0} onPress={() => { setAuto(false); setStep(step - 1); }} />
            <Pill small label={auto ? '⏸ Pausa' : '▶ Solo'} onPress={() => setAuto(!auto)} disabled={step >= total - 1 && !auto} />
            <View style={{ flex: 1 }}>
              <Pill small primary={step < total - 1} label={step < total - 1 ? 'Siguiente ›' : '✓ Último paso'} disabled={step >= total - 1} onPress={() => { setAuto(false); setStep(step + 1); }} />
            </View>
          </View>
        </Glass>

        <Pill small label="🎬 Ver como video" onPress={() => setVideo(true)} />

        {/* P095, el método de SimuVeda: primero predices, luego pruebas y al final te explican lo que pasó. */}
        {widget && lesson.predice ? (
          <>
            <SectionLabel>🔮 Primero, predice</SectionLabel>
            <Glass style={{ borderRadius: 18, padding: 14 }}>
              <QuizBlock items={[lesson.predice]} onDone={() => {}} />
            </Glass>
          </>
        ) : null}

        {widget ? (
          <>
            <SectionLabel>{`🧪 Pruébalo tú: ${widget.title}`}</SectionLabel>
            <Glass style={{ borderRadius: 18, padding: 14, gap: 12 }}>
              <widget.Component />
              {lesson.prueba?.length ? (
                <View style={{ gap: 4 }}>
                  <T size={13} weight="semibold">🎯 Prueba esto</T>
                  {lesson.prueba.map((p, i) => (
                    <T key={i} size={13} tone="muted">{`• ${p}`}</T>
                  ))}
                </View>
              ) : null}
            </Glass>
          </>
        ) : null}

        {lesson.breve ? (
          <>
            <SectionLabel>📌 En pocas palabras</SectionLabel>
            <Glass style={{ borderRadius: 18, padding: 14, gap: 8 }}>
              {(
                [
                  ['Qué es', lesson.breve.que],
                  ['Por qué importa', lesson.breve.porque],
                  ['A cambio de…', lesson.breve.compromiso],
                ] as const
              ).map(([titulo, texto]) => (
                <View key={titulo} style={{ gap: 1 }}>
                  <T size={12} weight="semibold" tone="muted">{titulo}</T>
                  <T size={14}>{texto}</T>
                </View>
              ))}
            </Glass>
          </>
        ) : null}

        <Simulador3D clave={key} titulo={lesson.title} resumen={lesson.summary} />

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

        <VideoSheet open={video} onClose={() => setVideo(false)} datos={datosVideo} />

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
