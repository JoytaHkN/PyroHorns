/** Una clase paso a paso: sonidos, frases (primero la piensas, luego la lees «a la chilena», la dices) y el resumen. */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import type { Lesson } from '@/data/clases';
import { gradeFromScore } from '@/data/clases';
import type { Language, Phrase, Sound } from '@/data/idiomas';
import { useIdiomas } from '@/store/idiomas';
import { usePalette } from '@/theme/use-palette';
import { Glass } from './glass';
import { PlasmaGradient } from './plasma';
import { Pill } from './premium';
import { SayPanel } from './say-panel';
import { T } from './text';

/** Cómo leerlo: la línea grande que se usa para pronunciar. */
function ReadAs({ text }: { text: string }) {
  return (
    <View style={{ gap: 2 }}>
      <T size={11} tone="muted" style={{ textTransform: 'uppercase', letterSpacing: 1 }}>Léelo así</T>
      <T size={22} weight="bold" tone="ink" selectable>{text}</T>
    </View>
  );
}

function SoundStep({ language, sound }: { language: Language; sound: Sound }) {
  return (
    <>
      <T size={12} tone="muted">Primero el sonido</T>
      <T size={28} weight="bold">{`${sound.symbol}  ${sound.ipa}`}</T>
      <T size={15}>{sound.tip}</T>
      {sound.say ? <ReadAs text={sound.say} /> : null}
      {(sound.pair ?? [sound.example]).map((word) => (
        <View key={word} style={{ gap: 4 }}>
          <T size={18} weight="semibold">{word}</T>
          <SayPanel lang={language.id} target={word} />
        </View>
      ))}
    </>
  );
}

function PhraseStep({ language, phrase, onScore }: { language: Language; phrase: Phrase; onScore: (grade: number) => void }) {
  const pal = usePalette();
  const [shown, setShown] = useState(false);
  return (
    <>
      <T size={12} tone="muted">{`¿Cómo dirías esto en ${language.name.toLowerCase()}? Inténtalo antes de mirar.`}</T>
      <T size={24} weight="bold">{phrase.es}</T>
      {shown ? (
        <>
          <View style={{ height: 1, backgroundColor: pal.line }} />
          <T size={22} weight="semibold" selectable>{phrase.target}</T>
          {phrase.roman ? <T size={15} selectable>{phrase.roman}</T> : null}
          {phrase.figurada ? <ReadAs text={phrase.figurada} /> : null}
          {phrase.note ? <T size={13} tone="muted">{`Ojo: ${phrase.note}`}</T> : null}
          <SayPanel lang={language.id} target={phrase.target} onScore={onScore} />
        </>
      ) : (
        <View style={{ flexDirection: 'row' }}>
          <Pill primary label="Ver cómo se dice" onPress={() => setShown(true)} />
        </View>
      )}
    </>
  );
}

export function LanguageClass({ language, lesson, number, onClose }: { language: Language; lesson: Lesson; number: number; onClose: () => void }) {
  const pal = usePalette();
  const [at, setAt] = useState(0);
  const [scores, setScores] = useState<Record<string, number>>({});
  const sounds = lesson.sounds.map((id) => language.sounds.find((s) => s.id === id)!);
  const phrases = lesson.phrases.map((id) => language.phrases.find((p) => p.id === id)!);
  const total = sounds.length + phrases.length;
  const finished = at >= total;
  const average = () => {
    const said = phrases.map((p) => scores[p.id]).filter((s) => s !== undefined);
    return said.length ? Math.round(said.reduce((a, b) => a + b, 0) / said.length) : 0;
  };
  const next = () => {
    if (at + 1 >= total) {
      // Las frases pasan al repaso según cómo salieron; las que no dijiste quedan como «difícil».
      const store = useIdiomas.getState();
      for (const p of phrases) store.grade(p.id, scores[p.id] === undefined ? 1 : gradeFromScore(scores[p.id]!));
      store.finishClass(lesson.id, average());
    }
    setAt(at + 1);
  };
  const phrase = at >= sounds.length ? phrases[at - sounds.length] : undefined;

  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <T weight="semibold" style={{ flex: 1 }}>{`Clase ${number} · ${lesson.title}`}</T>
        <Pressable onPress={onClose} accessibilityRole="button" hitSlop={10}>
          <T size={13} tone="muted">Salir</T>
        </Pressable>
      </View>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: pal.line, overflow: 'hidden' }}>
        <PlasmaGradient style={{ height: 6, width: `${Math.min(100, (at / total) * 100)}%` }} />
      </View>
      <Glass raised style={{ borderRadius: 24, padding: 18, gap: 14 }}>
        {finished ? (
          <>
            <T size={24} weight="bold">Clase terminada</T>
            {phrases.map((p) => (
              <View key={p.id} style={{ flexDirection: 'row', gap: 8 }}>
                <T size={14} style={{ flex: 1 }}>{p.target}</T>
                <T size={14} weight="semibold">{scores[p.id] === undefined ? 'sin decir' : `${scores[p.id]}/5`}</T>
              </View>
            ))}
            {language.prosody.length ? <T size={13} tone="muted">{`Para recordar: ${language.prosody[(number - 1) % language.prosody.length]}`}</T> : null}
            <T size={12} tone="muted">Las frases quedaron en tu repaso: vuelven antes las que salieron peor.</T>
            <View style={{ flexDirection: 'row' }}>
              <Pill primary label="Listo" icon="check" onPress={onClose} />
            </View>
          </>
        ) : phrase ? (
          <PhraseStep key={`${at}`} language={language} phrase={phrase} onScore={(g) => setScores((s) => ({ ...s, [phrase.id]: Math.max(g, s[phrase.id] ?? 0) }))} />
        ) : (
          <SoundStep key={`${at}`} language={language} sound={sounds[at]!} />
        )}
      </Glass>
      {finished ? null : (
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          {at > 0 ? <Pill label="Atrás" onPress={() => setAt(at - 1)} /> : null}
          <T size={12} tone="muted" style={{ flex: 1, textAlign: 'center' }}>{`Paso ${at + 1} de ${total}`}</T>
          <Pill primary label={at + 1 >= total ? 'Terminar' : 'Siguiente'} onPress={next} />
        </View>
      )}
    </View>
  );
}
