/**
 * «Aprender informática» (P103): seis cursos propios con diagramas que se recorren paso a paso, simuladores, preguntas y prácticas
 * en el Debian de la app, más las webs originales para practicar dentro de la app (sus autores a la vista; no se copia nada).
 */
import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { Bar, ProgressRing } from '@/components/estudio/ui';
import { Glass } from '@/components/glass';
import { Group, Item, SectionLabel } from '@/components/list';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { COURSES, lessonById, lessonKey } from '@/data/aprender';
import { WEBS } from '@/data/aprender/webs';
import { LEVEL_COUNT, progress as banditProgress } from '@/lib/bandit';
import { doneCount, useAprender } from '@/store/aprender';
import { useBandit } from '@/store/bandit';
import { usePalette } from '@/theme/use-palette';

const GRADIENT = ['#ff8a3d', '#e8452a'] as const;

export default function Aprender() {
  const pal = usePalette();
  const lessons = useAprender((s) => s.lessons);
  const last = useAprender((s) => s.last);
  const banditDone = useBandit((s) => banditProgress(s.levels));
  const total = COURSES.reduce((n, c) => n + c.lessons.length, 0);
  const done = COURSES.reduce((n, c) => n + doneCount(lessons, c.lessons.map((l) => lessonKey(c.id, l.id))), 0);
  const [lastCourse, lastLesson] = (last ?? '').split('/');
  const resume = last ? lessonById(lastCourse ?? '', lastLesson ?? '') : null;

  return (
    <Screen>
      <BackHeader title="Aprender informática" subtitle={`${COURSES.length} cursos · ${total} lecciones con diagramas, simuladores y práctica`} />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }}>
        <Glass raised style={{ borderRadius: 24, padding: 16, gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <ProgressRing pct={(done / total) * 100} label={`${done}/${total}`} sub="lecciones" />
            <View style={{ flex: 1, gap: 4 }}>
              <T size={16} weight="bold">{done ? '¡Vas avanzando!' : 'Aprende viendo cómo funciona'}</T>
              <T size={12} tone="muted">Cada lección: un diagrama animado paso a paso, un simulador para probar con tus manos, preguntas y una práctica en la terminal.</T>
            </View>
          </View>
          {resume ? (
            <Pill
              primary
              small
              icon="spark"
              label={`Seguir: ${resume.lesson.title}`}
              onPress={() => router.push({ pathname: '/aprender-leccion', params: { c: resume.course.id, l: resume.lesson.id } })}
            />
          ) : null}
        </Glass>

        <SectionLabel>Cursos</SectionLabel>
        {COURSES.map((c) => {
          const n = doneCount(lessons, c.lessons.map((l) => lessonKey(c.id, l.id)));
          return (
            <Pressable key={c.id} onPress={() => router.push({ pathname: '/aprender-curso', params: { c: c.id } })} accessibilityRole="button" accessibilityLabel={`${c.title}. ${n} de ${c.lessons.length} lecciones`}>
              <Glass style={{ borderRadius: 18, padding: 14, gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: pal.surface2, alignItems: 'center', justifyContent: 'center' }}>
                    <T size={22}>{c.emoji}</T>
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T size={15} weight="semibold">{c.title}</T>
                    <T size={12} tone="muted">{c.subtitle}</T>
                  </View>
                  <T size={16} tone="muted">▸</T>
                </View>
                <Bar pct={(n / c.lessons.length) * 100} colors={GRADIENT} />
                <T size={11} tone="muted">{`${n} de ${c.lessons.length} lecciones`}</T>
              </Glass>
            </Pressable>
          );
        })}

        <SectionLabel>Juego para practicar la terminal</SectionLabel>
        <Group>
          <Item
            first
            icon="term"
            title="Bandit: hackear jugando"
            subtitle={`Juego gratis de OverTheWire: ${LEVEL_COUNT} niveles con comandos reales de Linux; la clave de cada uno abre el siguiente.${banditDone ? `\nLlevas ${banditDone} de ${LEVEL_COUNT}.` : ''}`}
            onPress={() => router.push('/bandit')}
          />
        </Group>

        <SectionLabel>Webs para practicar</SectionLabel>
        <Group>
          {WEBS.map((w, i) => (
            <Item
              key={w.id}
              first={i === 0}
              icon="globe"
              title={w.name}
              subtitle={`${w.about}\n${w.author}${w.access === 'parcial' ? ' · una parte es de pago' : ''}${w.es ? ' · tiene español' : ' · en inglés'}`}
              onPress={() => router.push({ pathname: '/aprender-web', params: { w: w.id } })}
            />
          ))}
        </Group>
        <T size={11} tone="muted" style={{ paddingHorizontal: 4 }}>
          Las webs son de sus autores y se abren tal cual, sin copiar nada. Los cursos de aquí están hechos desde cero para PyroHorns y siguen los mismos temas.
        </T>
      </ScrollView>
    </Screen>
  );
}
