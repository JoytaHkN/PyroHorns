import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { Collapsible, Group, Item, SectionLabel } from '@/components/list';
import { ErrorBoundary } from '@/components/error-boundary';
import { StudySession } from '@/components/estudio/session';
import { AreaBadge, TopicRow } from '@/components/estudio/ui';
import { AnilloMeta } from '@/components/meta-viva';
import { Pill } from '@/components/premium';
import { areaOf, overallStats, streakOf, topicStats } from '@/lib/estudio-progreso';
import { LEVEL_COUNT } from '@/lib/bandit';
import { DeckReview } from '@/components/deck-review';
import { SubjectMaterial } from '@/components/subject-material';
import { Glass } from '@/components/glass';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { labText, labsFor } from '@/data/labs';
import { lessonsFor } from '@/data/lessons';
import { Markdown } from '@/components/markdown';
import { coursesForSubject } from '@/data/aprender/catalogo';
import { DECKS, MALLA, MODULES, RESOURCES, YEARS, type Subject } from '@/data/ciber';
import { useIncoming } from '@/store/incoming';
import { useMazos } from '@/store/mazos';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';
import { Alert } from '@/components/dialog';
import { VideoSheet } from '@/components/video/video-sheet';
import { VIDEO_DIR } from '@/lib/video/exportar';
import { guionDeTarjetas } from '@/lib/video/guiones';
import { TiraDeslizable } from '@/components/tira-deslizable';

function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  const pal = usePalette();
  return (
    <Pressable hitSlop={8} onPress={onPress} accessibilityRole="button" style={{ borderRadius: 999, borderWidth: 1, borderColor: on ? pal.ink : pal.line, backgroundColor: on ? pal.surface2 : 'transparent', paddingHorizontal: 12, paddingVertical: 7 }}>
      <T size={13} weight={on ? 'semibold' : 'regular'}>{label}</T>
    </Pressable>
  );
}

/** Ruta de estudio de Ingeniería en Ciberseguridad (malla de Iplacex): qué ver en cada asignatura y con qué material. */
export default function Ciberseguridad() {
  // Los hooks van ANTES de cualquier `return` (P125: «Estudiar ahora» cerraba la app con «Rendered fewer hooks than expected»).
  const pal = usePalette();
  const current = useSettings((s) => s.ciberBimestre);
  const setCurrent = useSettings((s) => s.setCiberBimestre);
  const decks = useMazos((s) => s.decks);
  const [open, setOpen] = useState<string | null>(`b${current}`);
  const [openLesson, setOpenLesson] = useState<string | null>(null);
  const [openLab, setOpenLab] = useState<string | null>(null);
  const [answered, setAnswered] = useState<string | null>(null);
  const [openSubject, setOpenSubject] = useState<string | null>(null);
  const [review, setReview] = useState<string | null>(null);
  const [session, setSession] = useState<Subject | null>(null);
  // P096: el repaso de las tarjetas de una asignatura como video.
  const [videoDe, setVideoDe] = useState<Subject | null>(null);
  const datosVideo = useMemo(() => {
    const cards = videoDe ? DECKS[videoDe.id] : null;
    return videoDe && cards ? { guion: guionDeTarjetas(cards, videoDe.name), diagrama: null, titulo: `Repaso: ${videoDe.name}`, nombre: `Repaso - ${videoDe.name}`, carpeta: VIDEO_DIR, galeria: 'Aprender' } : null;
  }, [videoDe]);
  const studied = useSettings((st) => st.ciberStudied);
  const days = useSettings((st) => st.ciberDays);
  const xp = useSettings((st) => st.ciberXp);
  const all = MALLA.flatMap((b) => b.subjects);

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
    router.navigate('/chat');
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

  if (session && DECKS[session.id]) {
    const area = areaOf(session.name);
    return (
      <Screen>
        <BackHeader title="Modo estudio" subtitle={session.name} />
        <ScrollView contentContainerStyle={{ padding: 12 }}>
          <ErrorBoundary donde="el modo estudio" onClose={() => setSession(null)}>
            <StudySession name={session.name} cards={DECKS[session.id]!} colors={area.colors} onClose={() => setSession(null)} />
          </ErrorBoundary>
        </ScrollView>
      </Screen>
    );
  }

  const streak = streakOf(days, Date.now());
  const overall = overallStats(studied, all);

  const subjectCard = (s: Subject) => {
    const area = areaOf(s.name);
    const st = topicStats(studied[s.id], s.topics);
    const isOpen = openSubject === s.id;
    return (
      <Glass key={s.id} style={{ borderRadius: 18, padding: 12, gap: 10 }}>
        <Pressable onPress={() => setOpenSubject(isOpen ? null : s.id)} accessibilityRole="button" accessibilityState={{ expanded: isOpen }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <AreaBadge area={area} />
          <View style={{ flex: 1, gap: 3 }}>
            <T weight="semibold" size={14} maxScale={1.3}>{s.name}</T>
            <T size={11} tone="muted" maxScale={1.3}>{`${area.label} · ${st.done} de ${st.total} temas${s.exam ? ' · examen supervisado' : ''}`}</T>
          </View>
          <AnilloMeta percent={st.pct} size={44} stroke={5} label={`${st.done}/${st.total}`} />
          <T size={14} tone="muted">{isOpen ? '▾' : '▸'}</T>
        </Pressable>
        {isOpen ? (
          <View style={{ gap: 10 }}>
            {s.module ? <T size={11} tone="muted">{`Diplomado ${s.module}: ${MODULES[s.module]}`}</T> : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {(DECKS[s.id]?.length ?? 0) >= 4 ? <Pill primary small icon="spark" label="Estudiar ahora" onPress={() => setSession(s)} /> : null}
              <Pill small icon="chat" label="Tutor" onPress={() => tutor(s)} />
              {DECKS[s.id] ? <Pill small icon="copy" label={`Tarjetas (${DECKS[s.id]!.length})`} onPress={() => startDeck(s)} /> : null}
              {(DECKS[s.id]?.length ?? 0) >= 4 ? <Pill small label="🎬 Repaso en video" onPress={() => setVideoDe(s)} /> : null}
              {coursesForSubject(s.id).map((c) => (
                <Pill key={c.id} small label={`${c.emoji} ${c.title}`} onPress={() => router.push({ pathname: '/aprender-curso', params: { c: c.id } })} />
              ))}
            </View>
            <View>
              <T size={12} weight="semibold" tone="muted">Marca lo que ya entiendes</T>
              {s.topics.map((t) => (
                <TopicRow key={t} text={t} done={(studied[s.id] ?? []).includes(t)} color={area.colors[1]} onToggle={() => { useSettings.getState().toggleCiberTopic(s.id, t); useSettings.getState().markCiberDay(); }} />
              ))}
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
      </Glass>
    );
  };

  const now = MALLA.find((b) => b.n === current);
  const hechos = (x: Subject) => topicStats(studied[x.id], x.topics);
  const primera = now?.subjects.find((x) => hechos(x).pct < 100) ?? now?.subjects[0];
  const siguiente = primera ? { s: primera, st: hechos(primera) } : null;

  return (
    <Screen>
      <BackHeader title="Ciberseguridad" subtitle="Ingeniería en Ciberseguridad · Iplacex" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }}>
        {/* P097: «Sigue con»: la asignatura que toca de este bimestre; racha y puntos como chips. */}
        {siguiente ? (
          <Glass raised style={{ borderRadius: 26, padding: 18, gap: 10 }}>
            <T size={11} weight="bold" tone="muted" style={{ letterSpacing: 1.4 }}>{`SIGUE CON · BIMESTRE ${current}`}</T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <View style={{ flex: 1, gap: 3 }}>
                <T size={18} weight="bold" maxScale={1.3}>{siguiente.s.name}</T>
                <T size={12} tone="muted" maxScale={1.3}>{`${siguiente.st.done === 0 ? 'Tema 1' : `${siguiente.st.done} de ${siguiente.st.total} temas`}${siguiente.s.exam ? ' · examen supervisado' : ''}`}</T>
              </View>
              <AnilloMeta percent={siguiente.st.pct} size={62} stroke={7} label={`${siguiente.st.done}/${siguiente.st.total}`} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Chip label={`🔥 ${streak} ${streak === 1 ? 'día' : 'días'}`} onPress={() => {}} />
              <Chip label={`⭐ ${xp}`} onPress={() => {}} />
              <T size={11} tone="muted" style={{ width: '100%', order: 5 } as object}>{`${overall.done}/${overall.total} temas · bimestre ${current}/20`}</T>
              <Pill small primary label="Estudiar ➤" onPress={() => ((DECKS[siguiente.s.id]?.length ?? 0) >= 4 ? setSession(siguiente.s) : setOpenSubject(siguiente.s.id))} />
            </View>
          </Glass>
        ) : null}

        {now ? (
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Pressable onPress={() => setCurrent(Math.max(1, current - 1))} accessibilityRole="button" accessibilityLabel="Bimestre anterior" hitSlop={8} style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: pal.line }}>
                <T size={18}>‹</T>
              </Pressable>
              <T weight="bold" size={14} maxScale={1.3} style={{ flex: 1, textAlign: 'center' }}>{`Bimestre ${current} · ${now.subjects.length} asignaturas`}</T>
              <Pressable onPress={() => setCurrent(Math.min(20, current + 1))} accessibilityRole="button" accessibilityLabel="Bimestre siguiente" hitSlop={8} style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: pal.line }}>
                <T size={18}>›</T>
              </Pressable>
            </View>
            {now.subjects.map(subjectCard)}
          </View>
        ) : null}

        <TiraDeslizable titulo="Más herramientas">
          <Pill small icon="cloud" label="Materia desde Drive" onPress={() => router.push('/materia-drive')} />
          <Pill small label="🛰️ Arsenal OSINT" onPress={() => router.push('/arsenal-osint')} />
          <Pill small label="🧪 Laboratorio en casa" onPress={() => router.push('/laboratorio-casa')} />
        </TiraDeslizable>
        <T size={11} tone="muted">ℹ Los temas son una guía general hecha por nosotros a partir del nombre de cada asignatura: sigue el programa y el material oficial de tu universidad.</T>

        {YEARS.map((y) => (
          <View key={y.label} style={{ gap: 6 }}>
            <SectionLabel>{y.label}</SectionLabel>
            {MALLA.filter((b) => b.n >= y.from && b.n <= y.to && b.n !== current).map((b) => (
              <Collapsible
                key={b.n}
                title={`Bimestre ${b.n}${b.n < current ? ' · listo' : ''}`}
                detail={b.subjects.map((x) => x.name).join(' · ')}
                open={open === `b${b.n}`}
                onToggle={() => setOpen(open === `b${b.n}` ? null : `b${b.n}`)}
              >
                <View style={{ gap: 8, opacity: b.n > current ? 0.92 : 1 }}>{b.subjects.map(subjectCard)}</View>
              </Collapsible>
            ))}
          </View>
        ))}
        <Group>
          <Item first icon="spark" title="Aprender informática" subtitle="Criptografía, sistemas operativos, redes, IA y diseño de sistemas, con diagramas animados y simuladores" onPress={() => router.push('/aprender')} />
          <Item icon="term" title="Bandit: hackear jugando" subtitle={`Juego gratis de OverTheWire: ${LEVEL_COUNT} niveles para aprender la terminal de Linux, con tu progreso y tus claves anotadas`} onPress={() => router.push('/bandit')} />
          <Item icon="spark" title="Auditoría de proyectos" subtitle="TruffleHog, Trivy y Floorplan para practicar sobre tu propio código" onPress={() => router.push('/auditoria')} />
          <Item icon="term" title="Laboratorio en casa" subtitle="Proxmox aislado, Kali, Wazuh, panel para tus máquinas y 3 ejercicios como defensor" onPress={() => router.push('/laboratorio-casa')} />
        </Group>
      </ScrollView>
      {datosVideo ? <VideoSheet open onClose={() => setVideoDe(null)} datos={datosVideo} /> : null}
    </Screen>
  );
}
