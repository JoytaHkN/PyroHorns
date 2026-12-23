import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { BackHandler, Pressable, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { EnglishRoutine, EnglishRules } from '@/components/english-routine';
import { EnglishScenes } from '@/components/english-scenes';
import { Glass } from '@/components/glass';
import { Collapsible, Group, Item, SectionLabel } from '@/components/list';
import { LanguageClass } from '@/components/language-class';
import { Chip, Pill } from '@/components/premium';
import { SayPanel } from '@/components/say-panel';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { lessonsOf } from '@/data/clases';
import { languageById, tutorPrompt, type Phrase } from '@/data/idiomas';
import { hear } from '@/lib/idiomas-voz';
import { nextLabels, studyQueue, type Grade } from '@/lib/srs';
import { useIdiomas } from '@/store/idiomas';
import { useIncoming } from '@/store/incoming';
import { usePalette } from '@/theme/use-palette';

type View_ = 'inicio' | 'clase' | 'repaso' | 'escenas' | 'rutina' | 'reglas' | 'sonidos' | 'frases' | 'entonacion';
const TITLES: Partial<Record<View_, string>> = { escenas: 'Escenas con misiones', repaso: 'Repaso de hoy', rutina: 'Rutina de 30 minutos', reglas: 'Reglas para sacar palabras', sonidos: 'Sonidos', frases: 'Frases', entonacion: 'Entonación y ritmo' };

function PhraseBody({ phrase }: { phrase: Phrase }) {
  return (
    <View style={{ gap: 4 }}>
      <T size={20} weight="semibold" selectable>{phrase.target}</T>
      {phrase.roman ? <T size={14} selectable>{phrase.roman}</T> : null}
      {phrase.figurada ? <T size={18} weight="bold" tone="ink" selectable>{`Léela así: ${phrase.figurada}`}</T> : null}
      {phrase.ipa ? <T size={12} tone="muted" selectable>{phrase.ipa}</T> : null}
      {phrase.note ? <T size={13} tone="muted">{`Ojo: ${phrase.note}`}</T> : null}
    </View>
  );
}

/** Un idioma: tu clase de hoy, las clases con su nota, el repaso y lo de consulta. */
export default function Idioma() {
  const { id = 'en' } = useLocalSearchParams<{ id: string }>();
  const language = languageById(id) ?? languageById('en')!;
  const english = language.id === 'en';
  const pal = usePalette();
  const cards = useIdiomas((s) => s.cards);
  const classes = useIdiomas((s) => s.classes);
  const [view, setView] = useState<View_>('inicio');
  const [lessonAt, setLessonAt] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [session, setSession] = useState<string[] | null>(null);
  const [at, setAt] = useState(0);
  const [shown, setShown] = useState(false);
  const lessons = useMemo(() => lessonsOf(language), [language]);
  const byId = useMemo(() => new Map(language.phrases.map((p) => [p.id, p])), [language]);
  // En el repaso entran las frases que ya viste en una clase (o repasaste): las nuevas se aprenden en las clases.
  const seen = language.phrases.map((p) => p.id).filter((pid) => cards[pid]);
  const due = studyQueue(seen, cards, Date.now(), 0);
  const current = session ? byId.get(session[at]!) : undefined;
  const nextLesson = lessons.findIndex((l) => classes[l.id] === undefined);
  const today = nextLesson < 0 ? 0 : nextLesson;

  // El gesto «atrás» vuelve a la portada del idioma antes de salir de él.
  useEffect(() => {
    if (view === 'inicio') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setView('inicio');
      return true;
    });
    return () => sub.remove();
  }, [view]);

  const startLesson = (i: number) => {
    setLessonAt(i);
    setView('clase');
  };
  const startReview = () => {
    setSession(due);
    setAt(0);
    setShown(false);
    setView('repaso');
  };
  const answer = (grade: Grade) => {
    if (!current || !session) return;
    useIdiomas.getState().grade(current.id, grade);
    setShown(false);
    if (at + 1 >= session.length) {
      setSession(null);
      setView('inicio');
    } else setAt(at + 1);
  };
  const talk = () => {
    useIncoming.getState().setDraft(tutorPrompt(language));
    router.navigate('/chat');
  };

  return (
    <Screen>
      <BackHeader title={language.name} subtitle={view === 'inicio' ? language.native : (TITLES[view] ?? language.native)} />
      <KeyboardAwareScrollView bottomOffset={80} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 12, gap: 10 }}>
        {view !== 'inicio' && view !== 'clase' ? (
          <View style={{ flexDirection: 'row' }}>
            <Chip icon="back" label={language.name} onPress={() => setView('inicio')} />
          </View>
        ) : null}

        {view === 'inicio' ? (
          <>
            <Glass raised fire style={{ borderRadius: 24, padding: 18, gap: 10 }}>
              <T size={12} tone="muted">{nextLesson < 0 ? 'Terminaste todas: repite la que quieras' : 'Tu clase de hoy'}</T>
              <T size={22} weight="bold">{`Clase ${today + 1} · ${lessons[today]!.title}`}</T>
              <T size={13} tone="muted">{`${lessons[today]!.sounds.length} sonidos y ${lessons[today]!.phrases.length} frases · unos 5 minutos`}</T>
              <View style={{ flexDirection: 'row' }}>
                <Pill primary label="Empezar" icon="spark" onPress={() => startLesson(today)} />
              </View>
            </Glass>
            <SectionLabel>Tus clases</SectionLabel>
            <Group>
              {lessons.map((l, i) => (
                <Item
                  key={l.id}
                  first={i === 0}
                  icon={classes[l.id] === undefined ? 'chevron' : 'check'}
                  title={`${i + 1}. ${l.title}`}
                  subtitle={classes[l.id] === undefined ? 'Sin hacer' : `Mejor nota ${classes[l.id]}/5`}
                  onPress={() => startLesson(i)}
                />
              ))}
            </Group>
            <SectionLabel>Practicar</SectionLabel>
            <Group>
              <Item first icon="refresh" title={due.length ? `Repaso de hoy (${due.length})` : 'Repaso al día'} subtitle="Las frases de tus clases, justo antes de olvidarlas" {...(due.length ? { onPress: startReview } : {})} />
              {english ? <Item icon="chat" title="Escenas con misiones" subtitle="Escuchas al personaje, contestas hablando y subes de nivel" onPress={() => setView('escenas')} /> : null}
              {english ? <Item icon="tasks" title="Rutina de 30 minutos" subtitle="Escuchar, escribir y conversar" onPress={() => setView('rutina')} /> : null}
              {english ? <Item icon="branch" title="Reglas: palabras que ya sabes" subtitle="-ción, -dad, -oso" onPress={() => setView('reglas')} /> : null}
              <Item icon="chat" title="Conversar con el tutor de IA" subtitle="Con correcciones pensadas para un chileno" onPress={talk} />
            </Group>
            <SectionLabel>Consultar</SectionLabel>
            <Group>
              <Item first icon="wave" title="Todos los sonidos" onPress={() => setView('sonidos')} />
              <Item icon="note" title="Todas las frases" onPress={() => setView('frases')} />
              <Item icon="sliders" title="Entonación y ritmo" onPress={() => setView('entonacion')} />
            </Group>
            <T size={12} tone="muted">{language.intro}</T>
          </>
        ) : null}

        {view === 'clase' ? <LanguageClass key={lessons[lessonAt]!.id} language={language} lesson={lessons[lessonAt]!} number={lessonAt + 1} onClose={() => setView('inicio')} /> : null}
        {view === 'escenas' && english ? <EnglishScenes /> : null}
        {view === 'rutina' && english ? <EnglishRoutine /> : null}
        {view === 'reglas' && english ? <EnglishRules /> : null}

        {view === 'repaso' && current && session ? (
          <Glass raised style={{ borderRadius: 22, padding: 16, gap: 12 }}>
            <T size={12} tone="muted">{`Tarjeta ${at + 1} de ${session.length} · di esto en ${language.name.toLowerCase()}:`}</T>
            <T size={22} weight="semibold">{current.es}</T>
            {shown ? (
              <>
                <PhraseBody phrase={current} />
                <SayPanel key={current.id} lang={language.id} target={current.target} />
                <T size={12} tone="muted">¿Cómo te fue?</T>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {(['Otra vez', 'Difícil', 'Bien', 'Fácil'] as const).map((label, g) => (
                    <Pressable key={label} onPress={() => answer(g as Grade)} accessibilityRole="button" style={{ flex: 1, alignItems: 'center', borderRadius: 14, paddingVertical: 8, backgroundColor: g === 2 ? pal.ink : pal.surface2 }}>
                      <T size={13} weight="semibold" style={g === 2 ? { color: pal.bg } : undefined}>{label}</T>
                      <T size={10} tone={g === 2 ? undefined : 'muted'} style={g === 2 ? { color: pal.bg } : undefined}>{nextLabels(cards[current.id], Date.now())[g]}</T>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : (
              <>
                <T size={13} tone="muted">Primero intenta decirlo en voz alta; recordar con esfuerzo fija mucho más que leer.</T>
                <View style={{ flexDirection: 'row' }}>
                  <Pill primary label="Mostrar la respuesta" onPress={() => setShown(true)} />
                </View>
              </>
            )}
          </Glass>
        ) : null}

        {view === 'sonidos' ? (
          language.sounds.map((s) => (
            <Collapsible key={s.id} title={`${s.symbol}  ${s.ipa}`} detail={`Ejemplo: ${s.example}`} open={open === s.id} onToggle={() => setOpen(open === s.id ? null : s.id)}>
              <T size={14}>{s.tip}</T>
              {s.say ? <T size={17} weight="bold" tone="ink" selectable>{s.say}</T> : null}
              {language.listen === false ? (
                (s.pair ?? [s.example]).map((word) => (
                  <View key={word} style={{ gap: 4 }}>
                    <T size={13} tone="muted">{word}</T>
                    <SayPanel lang={language.id} target={word} />
                  </View>
                ))
              ) : (
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  {/* Si el ejemplo es la primera palabra del par, no se repite el botón (sonaban dos iguales). */}
                  {s.example === s.pair?.[0] ? null : <Chip label={`🔊 ${s.example}`} onPress={() => void hear(s.example, language.id)} />}
                  {s.pair?.map((word) => <Chip key={word} label={`🔊 ${word}`} onPress={() => void hear(word, language.id, true)} />)}
                </View>
              )}
            </Collapsible>
          ))
        ) : null}

        {view === 'frases'
          ? language.phrases.map((p) => (
              <Collapsible key={p.id} title={p.target} detail={p.es} open={open === p.id} onToggle={() => setOpen(open === p.id ? null : p.id)}>
                <PhraseBody phrase={p} />
                <SayPanel lang={language.id} target={p.target} />
              </Collapsible>
            ))
          : null}

        {view === 'entonacion' ? (
          <Glass style={{ borderRadius: 18, padding: 14, gap: 10 }}>
            {language.prosody.map((line, i) => (
              <T key={i} size={14}>{`• ${line}`}</T>
            ))}
          </Glass>
        ) : null}
      </KeyboardAwareScrollView>
    </Screen>
  );
}
