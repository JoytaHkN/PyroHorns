/**
 * «Aprender informática» (P103): seis cursos propios con diagramas que se recorren paso a paso, simuladores, preguntas y prácticas
 * en el Debian de la app, más las webs originales para practicar dentro de la app (sus autores a la vista; no se copia nada).
 */
import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { Glass } from '@/components/glass';
import { AnilloMeta } from '@/components/meta-viva';
import { Group, Item, SectionLabel } from '@/components/list';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { COURSES, lessonKey } from '@/data/aprender';
import { WEBS } from '@/data/aprender/webs';
import { LEVEL_COUNT, progress as banditProgress } from '@/lib/bandit';
import { sigueCon } from '@/lib/aprender/sigue-con';
import { doneCount, useAprender } from '@/store/aprender';
import { useBandit } from '@/store/bandit';
import { usePalette } from '@/theme/use-palette';

export default function Aprender() {
  const pal = usePalette();
  const lessons = useAprender((s) => s.lessons);
  const last = useAprender((s) => s.last);
  const banditDone = useBandit((s) => banditProgress(s.levels));
  const total = COURSES.reduce((n, c) => n + c.lessons.length, 0);
  const done = COURSES.reduce((n, c) => n + doneCount(lessons, c.lessons.map((l) => lessonKey(c.id, l.id))), 0);
  const siguiente = sigueCon(COURSES, (c, l) => !!lessons[lessonKey(c, l)]?.done, last ?? null);
  const abrir = (c: string, l: string) => router.push({ pathname: '/aprender-leccion', params: { c, l } });

  return (
    <Screen>
      <BackHeader title="Aprender informática" subtitle={`${COURSES.length} cursos · ${total} lecciones con diagramas, simuladores y práctica`} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}>
        {/* P097: lo primero es seguir donde lo dejaste (el anillo es el de su curso). */}
        {siguiente ? (
          <Pressable onPress={() => abrir(siguiente.courseId, siguiente.lessonId)} accessibilityRole="button" accessibilityLabel={`Sigue con ${siguiente.lessonTitle}`}>
            <Glass raised style={{ borderRadius: 26, padding: 18, gap: 10 }}>
              <T size={11} weight="bold" tone="muted" style={{ letterSpacing: 1.4 }}>{done || last ? 'SIGUE CON' : 'EMPIEZA POR'}</T>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                <View style={{ flex: 1, gap: 3 }}>
                  <T size={18} weight="bold" maxScale={1.3} numberOfLines={3}>{siguiente.lessonTitle}</T>
                  <T size={12} tone="muted" maxScale={1.3}>{`${siguiente.courseTitle} · lección ${siguiente.numero} de ${siguiente.de}`}</T>
                </View>
                <AnilloMeta percent={(100 * siguiente.hechas) / siguiente.de} size={62} stroke={7} label={`${siguiente.hechas}/${siguiente.de}`} />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <T size={12} tone="muted" style={{ flex: 1 }}>{`${done} de ${total} lecciones en total`}</T>
                <Pill small primary label="Continuar ➤" onPress={() => abrir(siguiente.courseId, siguiente.lessonId)} />
              </View>
            </Glass>
          </Pressable>
        ) : (
          <Glass raised style={{ borderRadius: 26, padding: 18, gap: 6 }}>
            <T size={18} weight="bold">{`¡Terminaste las ${total} lecciones!`}</T>
            <T size={13} tone="muted">Puedes repasar cualquiera desde su curso.</T>
          </Glass>
        )}

        <SectionLabel>Todos los cursos</SectionLabel>
        {COURSES.map((c) => {
          const n = doneCount(lessons, c.lessons.map((l) => lessonKey(c.id, l.id)));
          return (
            <Pressable key={c.id} onPress={() => router.push({ pathname: '/aprender-curso', params: { c: c.id } })} accessibilityRole="button" accessibilityLabel={`${c.title}. ${n} de ${c.lessons.length} lecciones`}>
              <Glass style={{ borderRadius: 22, padding: 14 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: pal.surface2, alignItems: 'center', justifyContent: 'center' }}>
                    <T size={22}>{c.emoji}</T>
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T size={15} weight="semibold" maxScale={1.3}>{c.title}</T>
                    <T size={12} tone="muted" maxScale={1.3}>{c.subtitle}</T>
                  </View>
                  <AnilloMeta percent={(100 * n) / c.lessons.length} size={48} stroke={5} label={`${n}/${c.lessons.length}`} />
                </View>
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
