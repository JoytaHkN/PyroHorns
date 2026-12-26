import { File, Paths, Directory } from 'expo-file-system';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { TileGrid } from '@/components/tiles';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Tile3D } from '@/components/icons';
import { Collapsible, Group, Item, SectionLabel } from '@/components/list';
import { Markdown } from '@/components/markdown';
import { Chip, Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import manualEn from '@/data/manual.json';
import manualEs from '@/data/manual-es.json';
import manualOwn from '@/data/manual-propio.json';
import { EMERGENCY_PHONES, GUIDES, KIT, SURVIVAL_LINKS } from '@/data/supervivencia';
import { addFiles, embedModelPath } from '@/lib/doc-index';
import { longAnswer } from '@/lib/engine';
import { cleanArtifact } from '@/lib/estudio';
import { errorSummary } from '@/lib/log';
import { splitSections } from '@/lib/sections';
import { useLibrary } from '@/store/library';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';
import { Spinner } from '@/components/spinner';

const NOTEBOOK = 'Manual de supervivencia';
const CHAPTER_EMOJI: Record<string, string> = {
  Introduction: '📘', Psychology: '🧠', Planning: '🗺️', Kits: '🎒', Medicine: '🩺', Shelter: '⛺', Water: '💧', Fire: '🔥', Food: '🍖', Plants: '🌿',
  'Poisonous-Plants': '☠️', FishAndMollusks: '🐟', DangerousArthropods: '🦂', Animals: '🐺', Tools: '🪓', MultiTool: '🔧', RopesAndKnots: '🪢',
  DirectionFinding: '🧭', Signaling: '🚩', Desert: '🏜️', Tropical: '🌴', Cold: '❄️', Sea: '🌊', WaterCrossing: '🛶', Camouflage: '🍃', People: '🤝',
  HostileAreas: '⚠️', ManMadeHazards: '☢️', Weapons: '🏹', 'Self-defense': '🥋', Power: '🔋', BasicMechanicalSkills: '⚙️', CarRepair: '🚗', BlackoutDriving: '🌑',
  Pesca: '🎣',
};
const SPANISH = manualEs as Record<string, string>;
/** El manual con el texto en español ya traducido (sin modelo); lo que aún no lo está queda en inglés y se traduce a pedido. */
const translated = manualEn.map((m) => ({ ...m, text: SPANISH[m.id] ?? m.text, spanish: SPANISH[m.id] !== undefined }));
/** Capítulos propios de PyroHorns (docs/manual-propio), escritos en español; van después de «Peces y moluscos». */
const OWN_AFTER = translated.findIndex((m) => m.id === 'FishAndMollusks') + 1 || translated.length;
const manual = [...translated.slice(0, OWN_AFTER), ...manualOwn.map((m) => ({ ...m, spanish: true })), ...translated.slice(OWN_AFTER)];
/** Con el manual entero traducido no se ofrece traducir con el modelo del teléfono. */
const ALL_SPANISH = manual.every((m) => m.spanish);
const fail = (e: unknown) => Alert.alert('No se pudo', e instanceof Error ? e.message : errorSummary(e));

/** Emergencias: teléfonos, guías cortas, mochila y el manual completo. Todo sin internet. */
export default function Supervivencia() {
  const [open, setOpen] = useState<string | null>(null);
  const [chapter, setChapter] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const kit = useSettings((s) => s.survivalKit);
  const progress = useLibrary((s) => s.progress);
  const current = manual.find((m) => m.id === chapter);

  const ask = async () => {
    if (busy) return;
    if (!embedModelPath()) {
      Alert.alert('Falta el modelo de búsqueda', 'Se descarga al crear el primer cuaderno.', [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Ir', onPress: () => router.push('/biblioteca-nueva') },
      ]);
      return;
    }
    setBusy(true);
    try {
      const folder = new Directory(Paths.document, 'material', 'supervivencia');
      folder.create({ idempotent: true, intermediates: true });
      const files = manual.map((m) => {
        const file = new File(folder, `${m.title}.txt`);
        if (!file.exists || file.textSync() !== m.text) file.writeSync(m.text);
        return { name: file.name, uri: file.uri, source: `manual:${m.id}`, stamp: `${m.text.length}` };
      });
      const report = await useLibrary.getState().run((done, stopped) => addFiles(files, NOTEBOOK, done, stopped));
      if (report && !report.stopped) router.push({ pathname: '/cuadernos', params: { c: NOTEBOOK } });
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  if (current) return <Chapter key={current.id} title={current.title} text={current.text} spanish={current.spanish} onClose={() => setChapter(null)} />;

  return (
    <Screen>
      <BackHeader title="Supervivencia" subtitle="Emergencias sin internet" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {EMERGENCY_PHONES.map((p) => (
            <Pressable key={p.number} onPress={() => void Linking.openURL(`tel:${p.number}`)} accessibilityRole="button" accessibilityLabel={`Llamar a ${p.label}, ${p.number}`} style={{ width: '48%', flexGrow: 1 }}>
              <Glass raised style={{ borderRadius: 20, padding: 12, flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                <Tile3D emoji={p.emoji} size={36} />
                <View style={{ flex: 1 }}>
                  <T weight="semibold" size={18}>{p.number}</T>
                  <T size={11} tone="muted" numberOfLines={1}>{p.label}</T>
                </View>
              </Glass>
            </Pressable>
          ))}
        </View>
        <SectionLabel>Guías rápidas</SectionLabel>
        {GUIDES.map((g) => (
          <Collapsible key={g.id} title={`${g.emoji} ${g.title}`} detail={g.what} open={open === g.id} onToggle={() => setOpen(open === g.id ? null : g.id)}>
            <Markdown text={g.text} />
          </Collapsible>
        ))}
        <Collapsible title="🎒 Mochila de emergencia" detail={`${KIT.filter((k) => kit.includes(k)).length} de ${KIT.length} listas`} open={open === 'kit'} onToggle={() => setOpen(open === 'kit' ? null : 'kit')}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {KIT.map((k) => (
              <Chip key={k} label={`${kit.includes(k) ? '✓ ' : ''}${k}`} soft={!kit.includes(k)} onPress={() => useSettings.getState().toggleSurvivalKit(k)} />
            ))}
          </View>
        </Collapsible>
        <SectionLabel>Manual completo</SectionLabel>
        <Group>
          <Item first icon="chat" title="Preguntarle al manual" subtitle={progress ? `Preparando: ${Math.floor(progress.done) + 1} de ${progress.total}` : 'Lo convierte en un cuaderno (la primera vez tarda) y respondes en español'} onPress={() => void ask()} />
        </Group>
        <TileGrid columns={3} items={manual.map((m) => ({ key: m.id, emoji: CHAPTER_EMOJI[m.id] ?? '📄', label: m.title, onPress: () => setChapter(m.id) }))} />
        <T size={11} tone="muted">{`Manual de Survival Manual, traducido al español (basado en el manual de campo FM 21-76 del Ejército de EE. UU.). ${manualOwn.map((m) => `«${m.title}»`).join(', ')} ${manualOwn.length > 1 ? 'son propios' : 'es propio'} de PyroHorns.${ALL_SPANISH ? '' : ' Los capítulos que aún estén en inglés se pueden traducir con el modelo del teléfono.'}`}</T>
        <SectionLabel>Más recursos</SectionLabel>
        <Group>
          {SURVIVAL_LINKS.map((l, i) => (
            <Item key={l.url} first={i === 0} icon="globe" title={l.label} onPress={() => void Linking.openURL(l.url)} />
          ))}
        </Group>
      </ScrollView>
    </Screen>
  );
}

/** Un capítulo por partes; cada una se puede traducir. */
function Chapter({ title, text, spanish, onClose }: { title: string; text: string; spanish: boolean; onClose: () => void }) {
  const pal = usePalette();
  const [parts] = useState(() => splitSections(text));
  const [translated, setTranslated] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const [shown, setShown] = useState(6);
  const stop = useRef<AbortController | null>(null);

  const translate = async (i: number) => {
    if (busy !== null) return;
    setBusy(i);
    const control = new AbortController();
    stop.current = control;
    try {
      const raw = await longAnswer(`Traduce al español, sin añadir nada:\n\n${parts[i]}`, { maxChars: parts[i]!.length * 2, signal: control.signal, onText: (t) => setTranslated((all) => ({ ...all, [i]: cleanArtifact(t) })) });
      if (raw === null) throw new Error('Esto necesita un modelo local: elige uno en el selector del chat.');
      if (!cleanArtifact(raw) && !control.signal.aborted) throw new Error('El modelo no devolvió nada. Prueba otra vez o elige otro modelo.');
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };
  const close = () => {
    stop.current?.abort();
    onClose();
  };

  return (
    <Screen>
      <BackHeader title={title} />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
        <View style={{ flexDirection: 'row' }}>
          <Chip label="‹ Volver a Supervivencia" soft onPress={close} />
        </View>
        {parts.slice(0, shown).map((part, i) => (
          <Glass key={i} style={{ borderRadius: 18, padding: 14, gap: 8 }}>
            <Markdown text={part} />
            {/* La traducción va debajo: si reemplazara al original, la tarjeta encogería de golpe y se perdería de vista. */}
            {translated[i] ? (
              <View style={{ borderTopWidth: 1, borderColor: pal.line, paddingTop: 8, gap: 4 }}>
                <T size={11} weight="semibold" tone="muted">En español</T>
                <Markdown text={translated[i]!} />
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              {spanish ? null : busy === i ? (
                <>
                  <Spinner />
                  <T size={12} tone="muted" style={{ flex: 1 }}>{translated[i] ? 'Traduciendo…' : 'Leyendo el texto…'}</T>
                  <Pill small label="Detener" onPress={() => stop.current?.abort()} />
                </>
              ) : (
                <Chip label="Traducir al español" soft onPress={() => void translate(i)} />
              )}
            </View>
          </Glass>
        ))}
        {shown < parts.length ? <Pill label={`Ver más (${parts.length - shown})`} onPress={() => setShown((n) => n + 6)} /> : null}
      </ScrollView>
    </Screen>
  );
}
