import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Glass } from '@/components/glass';
import { Collapsible, Group, Item } from '@/components/list';
import { EnglishRoutine, EnglishRules } from '@/components/english-routine';
import { SayPanel } from '@/components/say-panel';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { languageById, tutorPrompt, type Phrase } from '@/data/idiomas';
import { hear } from '@/lib/idiomas-voz';
import { nextLabels, studyQueue, type Grade } from '@/lib/srs';
import { useIdiomas } from '@/store/idiomas';
import { useIncoming } from '@/store/incoming';
import { usePalette } from '@/theme/use-palette';

type Tab = 'rutina' | 'reglas' | 'hoy' | 'sonidos' | 'frases' | 'entonacion';
const TABS: { id: Tab; label: string }[] = [
  { id: 'hoy', label: 'Hoy' },
  { id: 'sonidos', label: 'Sonidos' },
  { id: 'frases', label: 'Frases' },
  { id: 'entonacion', label: 'Entonación' },
];

/** Método de los videos que mandó el usuario (2026-12-09): solo en inglés. */
const ENGLISH_TABS: { id: Tab; label: string }[] = [
  { id: 'rutina', label: 'Rutina 30 min' },
  { id: 'reglas', label: 'Reglas' },
];

function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  const pal = usePalette();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ borderRadius: 999, borderWidth: 1, borderColor: on ? pal.ink : pal.line, backgroundColor: on ? pal.surface2 : 'transparent', paddingHorizontal: 12, paddingVertical: 7 }}>
      <T size={13} weight={on ? 'semibold' : 'regular'}>{label}</T>
    </Pressable>
  );
}

function PhraseBody({ phrase }: { phrase: Phrase }) {
  return (
    <View style={{ gap: 4 }}>
      <T size={20} weight="semibold" selectable>{phrase.target}</T>
      {phrase.roman ? <T size={14} selectable>{phrase.roman}</T> : null}
      {phrase.ipa ? <T size={13} tone="muted" selectable>{phrase.ipa}</T> : null}
      {phrase.figurada ? <T size={14} selectable>{`Léela así: ${phrase.figurada}`}</T> : null}
      {phrase.note ? <T size={13} tone="muted">{`Cuidado: ${phrase.note}`}</T> : null}
    </View>
  );
}

/** Un idioma: repaso de hoy, sonidos desde el español de Chile, frases y entonación. */
export default function Idioma() {
  const { id = 'en' } = useLocalSearchParams<{ id: string }>();
  const language = languageById(id) ?? languageById('en')!;
  const pal = usePalette();
  const cards = useIdiomas((s) => s.cards);
  const [tab, setTab] = useState<Tab>('hoy');
  const [open, setOpen] = useState<string | null>(null);
  const [session, setSession] = useState<string[] | null>(null);
  const [at, setAt] = useState(0);
  const [shown, setShown] = useState(false);
  const [done, setDone] = useState(0);
  const byId = useMemo(() => new Map(language.phrases.map((p) => [p.id, p])), [language]);
  const queue = studyQueue(language.phrases.map((p) => p.id), cards, Date.now());
  const current = session ? byId.get(session[at]!) : undefined;

  const start = () => {
    setSession(queue);
    setAt(0);
    setShown(false);
    setDone(0);
  };
  const answer = (grade: Grade) => {
    if (!current || !session) return;
    useIdiomas.getState().grade(current.id, grade);
    setDone((n) => n + 1);
    setShown(false);
    if (at + 1 >= session.length) setSession(null);
    else setAt(at + 1);
  };
  const talk = () => {
    useIncoming.getState().setDraft(tutorPrompt(language));
    router.push('/chat');
  };

  return (
    <Screen>
      <BackHeader title={language.name} subtitle={language.native} />
      <View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingBottom: 6, flexWrap: 'wrap' }}>
        {[...(language.id === 'en' ? ENGLISH_TABS : []), ...TABS].map((t) => (
          <Chip key={t.id} label={t.label} on={tab === t.id} onPress={() => setTab(t.id)} />
        ))}
      </View>
      <KeyboardAwareScrollView bottomOffset={80} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 12, gap: 10 }}>
        <T size={13} tone="muted">{language.intro}</T>

        {tab === 'rutina' && language.id === 'en' ? <EnglishRoutine /> : null}
        {tab === 'reglas' && language.id === 'en' ? <EnglishRules /> : null}

        {tab === 'hoy' ? (
          session && current ? (
            <Glass raised style={{ borderRadius: 22, padding: 16, gap: 12 }}>
              <T size={12} tone="muted">{`Tarjeta ${at + 1} de ${session.length} · di esto en ${language.name.toLowerCase()}:`}</T>
              <T size={22} weight="semibold">{current.es}</T>
              {shown ? (
                <>
                  <PhraseBody phrase={current} />
                  <SayPanel lang={language.id} target={current.target} />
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
                  <Chip label="Mostrar la respuesta" on onPress={() => setShown(true)} />
                </>
              )}
            </Glass>
          ) : (
            <Group>
              <Item
                first
                icon="spark"
                title={done ? `¡Bien! Hoy repasaste ${done}` : queue.length ? `Estudiar hoy (${queue.length})` : 'Estás al día'}
                subtitle={queue.length ? 'Repaso espaciado: lo que toca repasar y unas pocas frases nuevas' : 'Vuelve mañana, o practica con el tutor'}
                onPress={queue.length ? start : undefined}
              />
              <Item icon="chat" title="Conversar con el tutor de IA" subtitle={`Practica ${language.name.toLowerCase()} con correcciones pensadas para un chileno`} onPress={talk} />
            </Group>
          )
        ) : null}

        {tab === 'sonidos' ? (
          <>
            <T size={12} tone="muted">Cada sonido se explica desde cómo hablas tú. Toca para ver cómo producirlo y practicarlo.</T>
            {language.sounds.map((s) => (
              <Collapsible key={s.id} title={`${s.symbol}  ${s.ipa}`} detail={`Ejemplo: ${s.example}`} open={open === s.id} onToggle={() => setOpen(open === s.id ? null : s.id)}>
                <T size={14}>{s.tip}</T>
                {language.listen === false ? (
                  <>
                    {s.say ? <T size={15} weight="semibold" selectable>{s.say}</T> : null}
                    {(s.pair ?? [s.example]).map((word) => (
                      <View key={word} style={{ gap: 4 }}>
                        <T size={13} tone="muted">{word}</T>
                        <SayPanel lang={language.id} target={word} />
                      </View>
                    ))}
                    <T size={11} tone="muted">Con una sola palabra el reconocedor se equivoca más: si dudas, repítela o dila dentro de una frase.</T>
                  </>
                ) : (
                  <>
                    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                      {/* Si el ejemplo es la primera palabra del par, no se repite el botón (sonaban dos iguales). */}
                      {s.example === s.pair?.[0] ? null : <Chip label={`🔊 ${s.example}`} onPress={() => void hear(s.example, language.id)} />}
                      {s.pair ? (
                        <>
                          <Chip label={`🔊 ${s.pair[0]}`} onPress={() => void hear(s.pair![0], language.id, true)} />
                          <Chip label={`🔊 ${s.pair[1]}`} onPress={() => void hear(s.pair![1], language.id, true)} />
                        </>
                      ) : null}
                    </View>
                    {s.pair ? <T size={11} tone="muted">Escucha las dos palabras seguidas: tu oído tiene que aprender a notar la diferencia.</T> : null}
                  </>
                )}
              </Collapsible>
            ))}
          </>
        ) : null}

        {tab === 'frases' ? (
          <>
            {language.phrases.map((p) => (
              <Collapsible key={p.id} title={p.target} detail={p.es} open={open === p.id} onToggle={() => setOpen(open === p.id ? null : p.id)}>
                <PhraseBody phrase={p} />
                <SayPanel lang={language.id} target={p.target} />
              </Collapsible>
            ))}
          </>
        ) : null}

        {tab === 'entonacion' ? (
          <Glass style={{ borderRadius: 18, padding: 14, gap: 10 }}>
            <T weight="semibold">Entonación y ritmo, comparados con el español de Chile</T>
            {language.prosody.map((line, i) => (
              <T key={i} size={14}>{`• ${line}`}</T>
            ))}
          </Glass>
        ) : null}
      </KeyboardAwareScrollView>
    </Screen>
  );
}
