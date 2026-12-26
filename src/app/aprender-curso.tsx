/** Un curso de «Aprender informática»: sus lecciones con el progreso, la web que lo acompaña y las asignaturas donde sirve. */
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { Bar } from '@/components/estudio/ui';
import { Glass } from '@/components/glass';
import { Group, Item, SectionLabel } from '@/components/list';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { WIDGETS } from '@/components/aprender/widgets';
import { courseById, lessonKey } from '@/data/aprender';
import { webById } from '@/data/aprender/webs';
import { MALLA } from '@/data/ciber';
import { doneCount, useAprender } from '@/store/aprender';
import { usePalette } from '@/theme/use-palette';

export default function AprenderCurso() {
  const pal = usePalette();
  const { c } = useLocalSearchParams<{ c?: string }>();
  const course = courseById(c ?? '');
  const lessons = useAprender((s) => s.lessons);

  if (!course) {
    return (
      <Screen>
        <BackHeader title="Curso" />
        <View style={{ padding: 16, gap: 12 }}>
          <T tone="muted">No se encontró el curso.</T>
          <Pill small label="Ver todos los cursos" onPress={() => router.replace('/aprender')} />
        </View>
      </Screen>
    );
  }

  const keys = course.lessons.map((l) => lessonKey(course.id, l.id));
  const n = doneCount(lessons, keys);
  const next = course.lessons.find((l) => !lessons[lessonKey(course.id, l.id)]?.done) ?? course.lessons[0]!;
  const web = webById(course.web);
  const subjects = MALLA.flatMap((b) => b.subjects).filter((s) => course.subjects.includes(s.id));
  const open = (id: string) => router.push({ pathname: '/aprender-leccion', params: { c: course.id, l: id } });

  return (
    <Screen>
      <BackHeader title={`${course.emoji} ${course.title}`} subtitle={course.subtitle} />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }}>
        <Glass raised style={{ borderRadius: 22, padding: 14, gap: 10 }}>
          <Bar pct={(n / course.lessons.length) * 100} colors={['#ff8a3d', '#e8452a']} />
          <T size={12} tone="muted">{`${n} de ${course.lessons.length} lecciones terminadas`}</T>
          <Pill primary small icon="spark" label={n ? `Seguir: ${next.title}` : `Empezar: ${next.title}`} onPress={() => open(next.id)} />
        </Glass>

        <SectionLabel>Lecciones</SectionLabel>
        {course.lessons.map((l, i) => {
          const p = lessons[lessonKey(course.id, l.id)];
          return (
            <Pressable key={l.id} onPress={() => open(l.id)} accessibilityRole="button" accessibilityLabel={`Lección ${i + 1}: ${l.title}${p?.done ? ', terminada' : ''}`}>
              <Glass style={{ borderRadius: 16, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: p?.done ? pal.ink : pal.line, backgroundColor: p?.done ? pal.surface2 : 'transparent' }}>
                  <T size={13} weight="bold" style={{ color: p?.done ? pal.ink : pal.muted }}>{p?.done ? '✓' : String(i + 1)}</T>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <T size={14} weight="semibold">{l.title}</T>
                  <T size={12} tone="muted">{l.summary}</T>
                  <T size={11} tone="muted">
                    {[`${l.steps.length} pasos`, l.widget ? `🧪 ${WIDGETS[l.widget].title}` : null, l.practice ? '💻 práctica' : null].filter(Boolean).join(' · ')}
                  </T>
                </View>
              </Glass>
            </Pressable>
          );
        })}

        {web ? (
          <>
            <SectionLabel>La web original</SectionLabel>
            <Group>
              <Item first icon="globe" title={web.name} subtitle={`${web.about}\n${web.author}`} onPress={() => router.push({ pathname: '/aprender-web', params: { w: web.id } })} />
            </Group>
          </>
        ) : null}

        {subjects.length ? (
          <>
            <SectionLabel>Te sirve para</SectionLabel>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {subjects.map((s) => (
                <View key={s.id} style={{ borderRadius: 999, borderWidth: 1, borderColor: pal.line, paddingHorizontal: 10, paddingVertical: 5 }}>
                  <T size={12}>{s.name}</T>
                </View>
              ))}
            </View>
            <Pill small label="Ir a Ciberseguridad" onPress={() => router.push('/ciberseguridad')} />
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
