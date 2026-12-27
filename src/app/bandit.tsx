/**
 * Bandit, de OverTheWire (P110): el juego gratis para aprender la terminal hackeando, con 34 niveles. El juego corre en los servidores
 * de OverTheWire y sus textos son suyos: aquí no se copia nada. La pantalla deja escrito en la terminal de Debian el comando para
 * entrar a cada nivel, abre sus páginas oficiales dentro de la app y guarda lo que anota la persona (progreso, la clave que va
 * encontrando y sus comandos), solo en el teléfono. Ninguna clave del juego va en el código.
 */
import { linuxState, terminalPaste } from '@pyrohorns/llama/src/terminal';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useToast } from 'heroui-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Field } from '@/components/aprender/ui';
import { Alert } from '@/components/dialog';
import { ProgressRing } from '@/components/estudio/ui';
import { Glass } from '@/components/glass';
import { Group, Item, SectionLabel } from '@/components/list';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import {
  BANDIT_URL,
  FIRST_LEVEL,
  HOST,
  LAST_LEVEL,
  LEVEL_COUNT,
  PORT,
  RULES_URL,
  cleanKey,
  currentLevel,
  hintDraft,
  pagesOf,
  plainSsh,
  progress,
  sshCommand,
  type LevelData,
} from '@/lib/bandit';
import { useBandit } from '@/store/bandit';
import { useIncoming } from '@/store/incoming';
import { usePalette } from '@/theme/use-palette';

const LEVELS = Array.from({ length: LEVEL_COUNT }, (_, i) => FIRST_LEVEL + i);

/** Cómo se juega, con palabras propias (lo de cada nivel está en el sitio oficial). */
const HOW = [
  `Bandit es un juego gratis de la comunidad OverTheWire para empezar desde cero con la terminal de Linux. Tiene ${LEVEL_COUNT} niveles, del ${FIRST_LEVEL} al ${LAST_LEVEL}.`,
  `Cada nivel es un usuario del servidor (bandit${FIRST_LEVEL}, bandit1…). Entras por SSH (${HOST}, puerto ${PORT}) y, con comandos reales de Linux, buscas la clave que abre el nivel siguiente.`,
  '«Conectar» deja escrito en tu terminal de Debian el comando para entrar: tú pulsas Intro (la primera vez SSH pregunta si confías en el servidor: escribe yes) y, cuando pida la clave, la pegas. «Objetivo» abre la página oficial del nivel dentro de la app.',
  'Anota la clave que encuentres y tus comandos: se guardan solo en tu teléfono.',
  'Sus reglas piden trabajar en una carpeta con nombre difícil de adivinar (por ejemplo con «mktemp -d», dentro de /tmp) y borrarla al terminar.',
];

export default function Bandit() {
  const { toast } = useToast();
  const levels = useBandit((s) => s.levels);
  const done = progress(levels);
  const now = currentLevel(levels);
  const [open, setOpen] = useState<number | null>(now);
  const [help, setHelp] = useState(done === 0);

  const connect = (level: number) => {
    const state = linuxState('debian');
    if (!state.supported) {
      // Fuera de Android no hay Debian aquí: se deja el comando en el portapapeles para pegarlo en cualquier terminal.
      void Clipboard.setStringAsync(plainSsh(level)).then(
        () => toast.show('Comando copiado: pégalo en tu terminal'),
        () => toast.show('No se pudo copiar'),
      );
      return;
    }
    if (!state.installed) {
      Alert.alert('Falta Debian', 'Para conectarte necesitas el Linux de la app. Se instala desde la Terminal.', [
        { text: 'Ahora no', style: 'cancel' },
        { text: 'Ir a la Terminal', onPress: () => router.push('/terminal/debian') },
      ]);
      return;
    }
    // Queda escrito sin Intro: se revisa y se ejecuta a mano (igual que «Enviar a la terminal» de los bloques de código).
    terminalPaste(sshCommand(level));
    const pass = useBandit.getState().levels[level]?.pass;
    if (pass) {
      void Clipboard.setStringAsync(pass).then(
        () => toast.show('Clave de este nivel copiada: pégala cuando SSH la pida'),
        () => undefined,
      );
    }
    router.push('/terminal/debian');
  };
  const page = (url: string) => router.push({ pathname: '/aprender-web', params: { w: 'bandit', u: url } });
  const hint = (level: number) => {
    // Queda escrito en el chat sin enviarse: se revisa y se envía a mano.
    useIncoming.getState().setDraft(hintDraft(level));
    router.navigate('/chat');
  };

  return (
    <Screen keyboard>
      <BackHeader title="Bandit" subtitle="Juego gratis para aprender la terminal · OverTheWire" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Glass raised style={{ borderRadius: 24, padding: 16, gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <ProgressRing pct={(done / LEVEL_COUNT) * 100} label={`${done}/${LEVEL_COUNT}`} sub="niveles" />
            <View style={{ flex: 1, gap: 4 }}>
              <T size={16} weight="bold">
                {done >= LEVEL_COUNT ? '¡Terminaste Bandit!' : done ? '¡Vas avanzando!' : 'Hackea jugando, desde el nivel 0'}
              </T>
              <T size={12} tone="muted">Cada nivel esconde la clave del siguiente. Los comandos son los reales de Linux.</T>
            </View>
          </View>
          <Pill primary small icon="term" label={`Conectar al nivel ${now}`} onPress={() => connect(now)} />
          <Pill small label={help ? 'Ocultar cómo se juega' : 'Cómo se juega'} onPress={() => setHelp(!help)} />
        </Glass>

        {help ? (
          <Glass style={{ borderRadius: 18, padding: 14, gap: 8 }}>
            {HOW.map((t, i) => (
              <T key={i} size={13}>{`${i + 1}. ${t}`}</T>
            ))}
          </Glass>
        ) : null}

        <SectionLabel>Niveles</SectionLabel>
        {LEVELS.map((n) => (
          <LevelRow
            key={n}
            n={n}
            data={levels[n]}
            current={n === now}
            open={open === n}
            onToggle={() => setOpen(open === n ? null : n)}
            onNext={(next) => setOpen(next)}
            onConnect={connect}
            onPage={page}
            onHint={hint}
          />
        ))}

        <SectionLabel>Sitio oficial</SectionLabel>
        <Group>
          <Item first icon="globe" title="Abrir Bandit en OverTheWire" subtitle="La portada del juego, tal cual, dentro de la app (en inglés)" onPress={() => page(BANDIT_URL)} />
          <Item icon="note" title="Reglas de OverTheWire" subtitle="Lo que piden a quienes juegan" onPress={() => page(RULES_URL)} />
        </Group>
        <T size={11} tone="muted" style={{ paddingHorizontal: 4 }}>
          Bandit es de la comunidad OverTheWire (overthewire.org), gratis y sostenida con donaciones. Sus textos son suyos: aquí se abren tal cual desde su sitio, no se copian. Lo que anotas se queda en tu teléfono.
        </T>
      </ScrollView>
    </Screen>
  );
}

interface RowProps {
  n: number;
  data: LevelData | undefined;
  current: boolean;
  open: boolean;
  onToggle: () => void;
  onNext: (n: number) => void;
  onConnect: (n: number) => void;
  onPage: (url: string) => void;
  onHint: (n: number) => void;
}

function LevelRow({ n, data, current, open, onToggle, onNext, onConnect, onPage, onHint }: RowProps) {
  const pal = usePalette();
  const status = data?.done ? 'Superado' : current ? 'Aquí vas' : 'Más adelante';
  return (
    <Glass style={{ borderRadius: 16, padding: 12, gap: 12 }}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`Nivel ${n}. ${status}${data?.pass ? '. Clave guardada' : ''}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
      >
        <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: data?.done || current ? pal.ink : pal.line, backgroundColor: data?.done ? pal.surface2 : 'transparent' }}>
          <T size={13} weight="bold" style={{ color: data?.done || current ? pal.ink : pal.muted }}>{data?.done ? '✓' : String(n)}</T>
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <T size={14} weight="semibold">{`Nivel ${n}`}</T>
          <T size={11} tone="muted">{`${status}${data?.pass ? ' · clave guardada' : ''}`}</T>
        </View>
        <T size={16} tone="muted">{open ? '▾' : '▸'}</T>
      </Pressable>
      {open ? <LevelBody n={n} data={data} onNext={onNext} onConnect={onConnect} onPage={onPage} onHint={onHint} /> : null}
    </Glass>
  );
}

function LevelBody({ n, data, onNext, onConnect, onPage, onHint }: Omit<RowProps, 'current' | 'open' | 'onToggle'>) {
  const { toast } = useToast();
  const nextPass = useBandit((s) => s.levels[n + 1]?.pass);
  const [key, setKey] = useState('');
  const [notes, setNotes] = useState(data?.notes ?? '');
  const latest = useRef(notes);
  latest.current = notes;
  const saveNotes = () => useBandit.getState().setNotes(n, latest.current);
  // Al cerrar el nivel (o pasar al siguiente) lo escrito en las notas queda guardado aunque el campo siga con el cursor.
  useEffect(() => () => useBandit.getState().setNotes(n, latest.current), [n]);

  const last = n === LAST_LEVEL;
  const pages = pagesOf(n);
  const save = () => {
    const clean = cleanKey(key);
    if (!clean) return;
    saveNotes();
    useBandit.getState().saveKey(n, clean);
    setKey('');
    toast.show(`Nivel ${n} superado: clave del nivel ${n + 1} guardada`);
    onNext(n + 1);
  };

  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Pill small primary icon="term" label="Conectar" onPress={() => onConnect(n)} />
        {pages.map((p) => (
          <Pill key={p.label} small icon="globe" label={p.label} onPress={() => onPage(p.url)} />
        ))}
        <Pill small icon="chat" label="Pedir una pista" onPress={() => onHint(n)} />
      </View>

      <T size={12} tone="muted">
        {n === FIRST_LEVEL
          ? 'La clave para entrar al nivel 0 está en su página «Cómo entrar».'
          : data?.pass
            ? 'Tienes la clave de este nivel guardada: «Conectar» la copia para que la pegues.'
            : `Aún no tienes la clave de este nivel: se encuentra en el nivel ${n - 1}.`}
      </T>

      {last ? (
        <T size={12} tone="muted">Es el último nivel por ahora: en su sitio, el nivel 34 todavía no existe.</T>
      ) : (
        <View style={{ gap: 8 }}>
          <Field
            label={`Clave que encontraste para el nivel ${n + 1}`}
            value={key}
            onChangeText={setKey}
            placeholder="Pégala aquí"
            mono
            selectTextOnFocus
            returnKeyType="done"
            onSubmitEditing={save}
          />
          <Pill small primary label={`Guardar clave y pasar al nivel ${n + 1}`} onPress={save} disabled={!cleanKey(key)} />
          {nextPass ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <T size={12} tone="muted">{`Ya hay una clave guardada para el nivel ${n + 1}.`}</T>
              <Pill small danger icon="trash" label="Borrar" onPress={() => useBandit.getState().clearKey(n + 1)} />
            </View>
          ) : null}
        </View>
      )}

      <Pill
        small
        label={data?.done ? 'Quitar «superado»' : 'Marcar como superado'}
        onPress={() => useBandit.getState().setDone(n, !data?.done)}
      />

      <Field
        label="Tus comandos y notas de este nivel (solo en tu teléfono)"
        value={notes}
        onChangeText={setNotes}
        onBlur={saveNotes}
        multiline
        placeholder="Los comandos que te sirvieron, lo que aprendiste…"
      />
    </View>
  );
}
