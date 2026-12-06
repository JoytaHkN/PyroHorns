import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { Button, Input, Switch, useToast } from 'heroui-native';
import { runImageTest } from '@/lib/selftest/images';
import { guideSteps, isVoiceItem } from '@/lib/selftest/guide';
import { useGuide } from '@/store/guide';
import { useEngine } from '@/store/engine';
import { useEffect, useState } from 'react';
import { AppState, ScrollView, Share, View } from 'react-native';
import { Card, Collapsible, Group, Item as ListItem, PlasmaTag } from '@/components/list';
import { Orb } from '@/components/orb';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { APP_BUILD } from '@/lib/app-build';
import { keepWorking } from '@/lib/background';
import { stamp } from '@/lib/full-report';
import { errorSummary } from '@/lib/log';
import { SHARED_MODELS_DIR } from '@/lib/model-files';
import { GROUPS, ITEMS, itemById, type Item } from '@/lib/selftest/checklist';
import { isHeavyItem, runSelfTest } from '@/lib/selftest/device';
import { formatSelfTest, isPriorityPending, itemMark, mark, priorityItems, summary, type Manual, type SelfTestRun } from '@/lib/selftest/report';
import { dictationName } from '@/lib/voice/model';
import { useSelfTest } from '@/store/selftest';
import { useSettings } from '@/store/settings';
import { a11yEnabled, hasAllFilesAccess, keepScreenOn, openAccessibilitySettings, writeTextFile } from '@pyrohorns/llama';

/** Las escrituras van en orden: la última manda. */
let saving: Promise<unknown> = Promise.resolve();
function save() {
  saving = saving.then(async () => {
    const { run, path } = useSelfTest.getState();
    if (run && path && hasAllFilesAccess()) await writeTextFile(path, formatSelfTest(run)).catch(() => {});
  });
}

/** Fuera del componente: sigue aunque se salga de la pantalla para probar algo. */
async function execute(onError: (e: unknown) => void, full: boolean) {
  const store = useSelfTest.getState();
  if (store.current !== null) return;
  const now = new Date();
  const run: SelfTestRun = {
    app: APP_BUILD,
    at: now.getTime(),
    voice: dictationName(),
    // La rápida no carga los modelos grandes: de esas casillas se conserva lo de la última prueba completa.
    auto: full
      ? {}
      : Object.fromEntries(
          ITEMS.filter((i) => isHeavyItem(i) && store.run?.auto[i.id]).map((i) => [i.id, { ...store.run!.auto[i.id]!, lines: [...store.run!.auto[i.id]!.lines.filter((l) => l !== '(de la última prueba completa)'), '(de la última prueba completa)'] }]),
        ),
    // Las marcas a mano se conservan entre compilaciones: el informe dice en cuál se pusieron (antes se borraban al instalar).
    manual: store.run?.manual ?? {},
    manualApp: store.run?.manualApp ?? {},
    notes: store.run?.notes ?? {},
    custom: [],
  };
  store.start(run, `${SHARED_MODELS_DIR}/diagnosticos/autoprueba-${stamp(now).replace(' ', '_').replace(/:/g, '')}.txt`);
  store.setCurrent('Empezando…');
  keepScreenOn(true);
  // P41: sigue aunque se salga de la app o se bloquee.
  const done = keepWorking('Autoprueba en marcha…');
  try {
    await runSelfTest(run, (next, current) => {
      useSelfTest.getState().update(next);
      useSelfTest.getState().setCurrent(current);
      save();
    }, full);
  } catch (e) {
    onError(e);
  } finally {
    done();
    keepScreenOn(false);
    useSelfTest.getState().setCurrent(null);
  }
}

/**
 * P99: «Ir a probar» abre la pantalla, activa la guía de dónde tocar y usa la misma frase de prueba en todas: en el chat queda escrita
 * en el cuadro de mensaje; en las casillas de voz se muestra para decirla.
 */
function goTest(item: Item) {
  const phrase = useSelfTest.getState().phrase.trim();
  const voice = isVoiceItem(item);
  router.push(item.go!);
  useGuide.getState().start(item.id, guideSteps(item.manual ?? ''), voice && phrase ? phrase : null);
  if (phrase && !voice && item.go === '/chat') setTimeout(() => useEngine.getState().setDictated({ text: phrase }), 700);
}

function Row({ item, run }: { item: Item; run: SelfTestRun }) {
  const auto = run.auto[item.id];
  const chosen = run.manual[item.id];
  const set = (value: Manual) => {
    useSelfTest.getState().mark(item.id, value);
    save();
  };
  return (
    <View style={{ gap: 4, paddingVertical: 6 }}>
      <T size={13} weight="semibold">
        {itemMark(item, run)} {item.id}. {item.title}
      </T>
      {auto ? (
        <T size={11} tone="muted" selectable>
          App {mark(auto.ok)}: {auto.lines.join('\n')}
        </T>
      ) : null}
      {item.manual ? (
        <>
          <T size={12}>{item.manual}</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button size="sm" variant={chosen === 'ok' ? 'primary' : 'secondary'} onPress={() => set('ok')}>
              <Button.Label>Pasa</Button.Label>
            </Button>
            <Button size="sm" variant={chosen === 'fail' ? 'danger' : 'secondary'} onPress={() => set('fail')}>
              <Button.Label>Falla</Button.Label>
            </Button>
            {item.go ? (
              <Button size="sm" variant="ghost" onPress={() => goTest(item)}>
                <Button.Label>Ir a probar</Button.Label>
              </Button>
            ) : null}
          </View>
          {chosen === 'fail' ? (
            <Input
              value={run.notes?.[item.id] ?? ''}
              onChangeText={(text) => useSelfTest.getState().setNote(item.id, text)}
              onBlur={save}
              placeholder="¿Qué pasó? (opcional, ayuda a corregirlo)"
              accessibilityLabel={`Qué pasó en la casilla ${item.id}`}
              multiline
            />
          ) : null}
        </>
      ) : null}
    </View>
  );
}

/** P99: lo marcado bien a mano en una compilación anterior (sale al final). */
const markedBefore = (item: Item, run: SelfTestRun) =>
  !!item.manual && run.manual[item.id] === 'ok' && !isPriorityPending(item, run) && (run.manualApp?.[item.id] ?? '') !== APP_BUILD;

/** P99: la frase de prueba (igual en todas las casillas) y las favoritas para elegir. */
function PhraseBox() {
  const phrase = useSelfTest((s) => s.phrase);
  const favorites = useSelfTest((s) => s.favorites);
  const { setPhrase, toggleFavorite } = useSelfTest.getState();
  return (
    <Group>
      <View style={{ padding: 12, gap: 6 }}>
        <T weight="bold" size={15}>Frase de prueba</T>
        <T size={12} tone="muted">
          La misma en todas las casillas: al tocar «Ir a probar» queda escrita en el chat (en las de voz, te la muestra para decirla).
        </T>
        <Input value={phrase} onChangeText={setPhrase} placeholder="Escribe la frase que quieres probar" accessibilityLabel="Frase de prueba" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {phrase.trim() ? (
            <Button size="sm" variant="secondary" onPress={() => toggleFavorite(phrase)}>
              <Button.Label>{favorites.includes(phrase.trim()) ? '★ Quitar de favoritas' : '☆ Guardar como favorita'}</Button.Label>
            </Button>
          ) : null}
          {favorites.map((f) => (
            <Button key={f} size="sm" variant={f === phrase.trim() ? 'primary' : 'ghost'} onPress={() => setPhrase(f)}>
              <Button.Label>{f.length > 28 ? `${f.slice(0, 27)}…` : f}</Button.Label>
            </Button>
          ))}
        </View>
      </View>
    </Group>
  );
}

/** Control automático (P45): lo enciende el usuario en Accesibilidad. También confirma las alarmas pedidas (P56). */
function AutoControl() {
  const everywhere = useSettings((s) => s.a11yEverywhere);
  const setEverywhere = useSettings((s) => s.setA11yEverywhere);
  const [enabled, setEnabled] = useState(() => a11yEnabled());
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setEnabled(a11yEnabled()));
    return () => sub.remove();
  }, []);
  return (
    <Group>
      <ListItem
        first
        icon="check"
        title="Control automático"
        subtitle={
          enabled
            ? 'Encendido: confirma las alarmas que pides y, en la Autoprueba, recorre pantallas y toma capturas (pueden mostrar nombres o notificaciones).'
            : 'Apagado. Toca y enciende «PyroHorns · alarmas y Autoprueba» en Accesibilidad (en «Servicios instalados» o «descargados»).'
        }
        onPress={() => openAccessibilitySettings()}
        end={enabled ? <PlasmaTag>Listo</PlasmaTag> : undefined}
      />
      <ListItem
        icon="lock"
        title="En cualquier app"
        subtitle={everywhere ? 'Captura también si hay otra app delante.' : 'Solo PyroHorns, Reloj, Calendario, Teléfono, Ajustes e inicio.'}
        onPress={() => setEverywhere(!everywhere)}
        end={<Switch isSelected={everywhere} onSelectedChange={setEverywhere} />}
      />
    </Group>
  );
}

/** Autoprueba (P38, P39): toda la lista de pruebas, lo que la app comprueba sola y lo que se marca a mano. */
export default function SelfTest() {
  const { toast } = useToast();
  const native = useEngine((s) => s.native);
  const run = useSelfTest((s) => s.run);
  const path = useSelfTest((s) => s.path);
  const current = useSelfTest((s) => s.current);
  const [open, setOpen] = useState<string | null>(null);
  const running = current !== null;
  // P85: autoprueba de imágenes aparte (larga): un modelo tras otro con la misma petición.
  const [imagesLine, setImagesLine] = useState<string | null>(null);
  const runImages = () => {
    setImagesLine('Empezando…');
    keepScreenOn(true);
    const done = keepWorking('Autoprueba de imágenes…');
    void runImageTest(setImagesLine)
      .then((path) => toast.show({ variant: 'success', label: 'Prueba de imágenes guardada', description: path }))
      .catch((e: unknown) => toast.show({ variant: 'danger', label: 'Prueba de imágenes', description: errorSummary(e) }))
      .finally(() => {
        done();
        keepScreenOn(false);
        setImagesLine(null);
      });
  };

  const start = (full: boolean) =>
    void execute((e) => toast.show({ variant: 'danger', label: 'La autoprueba se detuvo', description: errorSummary(e) }), full);

  return (
    <Screen>
      <BackHeader title="Autoprueba" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}>
        <T size={13} tone="muted">
          Recorre toda la lista de pruebas: lo que puede lo comprueba sola y el resto lo marcas tú con «Pasa» o «Falla». Usa
          conversaciones, una nota y un evento de prueba que borra. Al final abre Reloj, Calendario y el marcador con 000 (no
          llama); sin el control automático, vuelve con «atrás». La rápida (≈ 3 minutos) no carga los modelos grandes; la completa sí, y con ellos el teléfono puede ir lento un rato. Deja la pantalla encendida.
        </T>
        {native ? <AutoControl /> : null}
        {native ? (
          <Group>
            <ListItem first icon="check" title="Grabar frases" subtitle="Tu voz, en silencio y con ruido, para probar el dictado." onPress={() => router.push('/grabar')} />
          </Group>
        ) : null}
        {native ? (
          <>
            <Card center onPress={running ? undefined : () => start(false)}>
              <T weight="semibold" tone="ink">
                {running ? 'Probando…' : 'Ejecutar rápida (sin modelos grandes)'}
              </T>
            </Card>
            {!running ? (
              <Card center onPress={() => start(true)}>
                <T size={13}>Ejecutar completa (carga Nemotron y Dory; pesada)</T>
              </Card>
            ) : null}
            {!running ? (
              <Card center onPress={imagesLine ? undefined : runImages}>
                <T size={13}>{imagesLine ?? 'Prueba de imágenes (misma petición a cada modelo, uno tras otro; larga y calienta)'}</T>
              </Card>
            ) : null}
          </>
        ) : (
          <T tone="muted">Solo en la app de Android.</T>
        )}
        {current ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Orb size={10} active />
            <T size={13} tone="muted" style={{ flex: 1 }}>
              {current}
            </T>
          </View>
        ) : null}
        {run ? (
          <>
            <T weight="bold" size={16}>
              {summary(run)}
            </T>
            <T size={12} tone="muted" selectable>
              {hasAllFilesAccess()
                ? `Se guarda solo en ${path}. Dile a tu agente «lee la autoprueba».`
                : 'Sin «Todo el almacenamiento» no se guarda solo: cópialo o compártelo.'}
            </T>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button size="sm" variant="secondary" onPress={() => void Clipboard.setStringAsync(formatSelfTest(run)).then(() => toast.show({ label: 'Copiado' }))}>
                <Button.Label>Copiar resultado</Button.Label>
              </Button>
              <Button size="sm" variant="secondary" onPress={() => void Share.share({ message: formatSelfTest(run) }).catch(() => {})}>
                <Button.Label>Compartir</Button.Label>
              </Button>
            </View>
            <PhraseBox />
            {priorityItems(run).length ? (
              <Group>
                <View style={{ padding: 12, gap: 4 }}>
                  <T weight="bold" size={15}>
                    ★ Pendientes prioritarios · {priorityItems(run).length}
                  </T>
                  <T size={12} tone="muted">
                    Todo lo que falta marcar a mano, lo nuevo primero. Al marcarlo pasa a su grupo.
                  </T>
                  {priorityItems(run).map((item) => (
                    <Row key={item.id} item={item} run={run} />
                  ))}
                </View>
              </Group>
            ) : null}
            {GROUPS.map((group) => {
              const items = group.ids.map(itemById).filter((item) => !isPriorityPending(item, run) && !markedBefore(item, run));
              if (!items.length) return null;
              const marks = items.map((item) => itemMark(item, run));
              const count = (m: string) => marks.filter((x) => x === m).length;
              return (
                <Collapsible
                  key={group.title}
                  title={group.title}
                  detail={`${count('✓')}/${items.length} bien · ${count('✗')} fallan · ${count('·')} a mano`}
                  open={open === group.title}
                  onToggle={() => setOpen((v) => (v === group.title ? null : group.title))}
                >
                  {items.map((item) => (
                    <Row key={item.id} item={item} run={run} />
                  ))}
                </Collapsible>
              );
            })}
            {/* P99: al final, lo marcado bien en compilaciones anteriores (lo pendiente y lo nuevo, arriba). */}
            {ITEMS.some((item) => markedBefore(item, run)) ? (
              <Collapsible
                title="Ya marcadas antes"
                detail={`${ITEMS.filter((item) => markedBefore(item, run)).length} con ✓ de otra compilación`}
                open={open === 'antes'}
                onToggle={() => setOpen((v) => (v === 'antes' ? null : 'antes'))}
              >
                {ITEMS.filter((item) => markedBefore(item, run)).map((item) => (
                  <Row key={item.id} item={item} run={run} />
                ))}
              </Collapsible>
            ) : null}
            {run.custom.map((c, i) => (
              <T key={i} size={12} selectable>
                {mark(c.ok)} {c.lines.join('\n')}
              </T>
            ))}
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
