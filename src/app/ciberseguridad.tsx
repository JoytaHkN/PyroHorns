import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { Collapsible, Group, Item, SectionLabel } from '@/components/list';
import { DeckReview } from '@/components/deck-review';
import { SubjectMaterial } from '@/components/subject-material';
import { Glass } from '@/components/glass';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { labText, labsFor } from '@/data/labs';
import { lessonsFor } from '@/data/lessons';
import { Markdown } from '@/components/markdown';
import { DECKS, MALLA, MODULES, RESOURCES, YEARS, type Subject } from '@/data/ciber';
import { useIncoming } from '@/store/incoming';
import { useMazos } from '@/store/mazos';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';
import { Alert } from '@/components/dialog';

function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  const pal = usePalette();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ borderRadius: 999, borderWidth: 1, borderColor: on ? pal.ink : pal.line, backgroundColor: on ? pal.surface2 : 'transparent', paddingHorizontal: 12, paddingVertical: 7 }}>
      <T size={13} weight={on ? 'semibold' : 'regular'}>{label}</T>
    </Pressable>
  );
}

/** Ruta de estudio de Ingeniería en Ciberseguridad (malla de Iplacex): qué ver en cada asignatura y con qué material. */
export default function Ciberseguridad() {
  const current = useSettings((s) => s.ciberBimestre);
  const setCurrent = useSettings((s) => s.setCiberBimestre);
  const decks = useMazos((s) => s.decks);
  const [open, setOpen] = useState<string | null>(`b${current}`);
  const [openLesson, setOpenLesson] = useState<string | null>(null);
  const [openLab, setOpenLab] = useState<string | null>(null);
  const [answered, setAnswered] = useState<string | null>(null);
  const [openSubject, setOpenSubject] = useState<string | null>(null);
  const [review, setReview] = useState<string | null>(null);

  const startDeck = (s: Subject) => {
    const id = `ciber:${s.id}`;
    if (!decks[id]) useMazos.getState().add(id, s.name, DECKS[s.id]!);
    setReview(id);
  };
  const addLesson = (s: Subject, cards: { q: string; a: string }[]) => {
    const added = useMazos.getState().add(`ciber:${s.id}`, s.name, [...(decks[`ciber:${s.id}`] ? [] : (DECKS[s.id] ?? [])), ...cards]);
    Alert.alert('Repaso', added ? `${added} tarjetas nuevas en «${s.name}».` : 'Esas preguntas ya estaban.');
  };
  const tutor = (s: Subject) => {
    useIncoming.getState().setDraft(
      `Soy estudiante de Ingeniería en Ciberseguridad (Iplacex) y voy en el bimestre ${current}. Quiero estudiar «${s.name}»: temas ${s.topics.join('; ')}. ` +
        'Explícamelo paso a paso con ejemplos simples y hazme 3 preguntas al final para comprobar que entendí. Si algo es de leyes, dime que lo confirme en la fuente oficial.',
    );
    router.push('/chat');
  };

  if (review && decks[review]) {
    return (
      <Screen>
        <BackHeader title="Repaso" subtitle={decks[review]!.name} />
        <ScrollView contentContainerStyle={{ padding: 12 }}>
          <DeckReview deck={decks[review]!} onClose={() => setReview(null)} />
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen>
      <BackHeader title="Ciberseguridad" subtitle="Ingeniería en Ciberseguridad · Iplacex" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 8 }}>
        <View style={{ flexDirection: 'row' }}>
          <Chip label="☁️ Materia desde Drive" onPress={() => router.push('/materia-drive')} />
        </View>
        <Glass style={{ borderRadius: 18, padding: 12, gap: 8 }}>
          <T weight="semibold">{`Vas en el bimestre ${current} de 20`}</T>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Chip label="− Anterior" onPress={() => setCurrent(current - 1)} />
            <Chip label="Siguiente +" onPress={() => setCurrent(current + 1)} />
          </View>
          <T size={11} tone="muted">
            Los temas son una guía general hecha por nosotros a partir del nombre de cada asignatura: sigue el programa y el material oficial de tu universidad.
          </T>
        </Glass>
        {YEARS.map((y) => (
          <View key={y.label} style={{ gap: 6 }}>
            <SectionLabel>{y.label}</SectionLabel>
            {MALLA.filter((b) => b.n >= y.from && b.n <= y.to).map((b) => (
              <Collapsible
                key={b.n}
                title={`Bimestre ${b.n}${b.n === current ? ' · aquí vas' : b.n < current ? ' · listo' : ''}`}
                detail={b.subjects.map((s) => s.name).join(' · ')}
                open={open === `b${b.n}`}
                onToggle={() => setOpen(open === `b${b.n}` ? null : `b${b.n}`)}
              >
                {b.subjects.map((s) => (
                  <View key={s.id} style={{ gap: 6 }}>
                    <Pressable onPress={() => setOpenSubject(openSubject === s.id ? null : s.id)} accessibilityRole="button">
                      <T weight="semibold">{`${openSubject === s.id ? '▾' : '▸'} ${s.name}${s.exam ? '  · examen supervisado' : ''}`}</T>
                      {s.module ? <T size={11} tone="muted">{`Diplomado ${s.module}: ${MODULES[s.module]}`}</T> : null}
                    </Pressable>
                    {openSubject === s.id ? (
                      <View style={{ gap: 6, paddingLeft: 10 }}>
                        {s.topics.map((t) => (
                          <T key={t} size={13}>{`• ${t}`}</T>
                        ))}
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                          <Chip label="🧑‍🏫 Estudiar con el tutor" onPress={() => tutor(s)} />
                          {DECKS[s.id] ? <Chip label={`🃏 Tarjetas (${DECKS[s.id]!.length})`} on onPress={() => startDeck(s)} /> : null}
                        </View>
                        <SubjectMaterial subject={s} />
                        {lessonsFor(s.id).map((lesson) => {
                          const key = `${s.id}:${lesson.title}`;
                          return (
                            <View key={key} style={{ gap: 6 }}>
                              <Chip label={`📘 ${lesson.title}`} on={openLesson === key} onPress={() => setOpenLesson(openLesson === key ? null : key)} />
                              {openLesson === key ? (
                                <>
                                  <Markdown text={lesson.body} />
                                  <Chip label="➕ Pasar sus preguntas al repaso" onPress={() => addLesson(s, lesson.cards)} />
                                </>
                              ) : null}
                            </View>
                          );
                        })}
                        {labsFor(s.id).map((lab) => (
                          <View key={lab.title} style={{ gap: 6 }}>
                            <Chip label={`🧪 Laboratorio: ${lab.title}`} on={openLab === lab.title} onPress={() => setOpenLab(openLab === lab.title ? null : lab.title)} />
                            {openLab === lab.title ? (
                              <>
                                <Markdown text={labText(lab)} />
                                <Chip label={answered === lab.title ? lab.answer : 'Ver respuesta'} onPress={() => setAnswered(lab.title)} />
                              </>
                            ) : null}
                          </View>
                        ))}
                        {(s.links ?? []).map((k) => (
                          <Pressable key={k} onPress={() => void Linking.openURL(RESOURCES[k]!.url)} accessibilityRole="link">
                            <T size={12} style={{ textDecorationLine: 'underline' }}>{`🔗 ${RESOURCES[k]!.label}`}</T>
                          </Pressable>
                        ))}
                      </View>
                    ) : null}
                  </View>
                ))}
              </Collapsible>
            ))}
          </View>
        ))}
        <Group>
          <Item first icon="spark" title="Auditoría de proyectos" subtitle="TruffleHog, Trivy y Floorplan para practicar sobre tu propio código" onPress={() => router.push('/auditoria')} />
        </Group>
      </ScrollView>
    </Screen>
  );
}
