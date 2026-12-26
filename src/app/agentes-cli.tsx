/** Versión y actualizaciones de los CLI del Taller (Codex, OpenCode, Antigravity): ver AGENTS.md (P142). */
import { hasAllFilesAccess } from '@pyrohorns/llama';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Group, Item, SectionLabel } from '@/components/list';
import { Markdown } from '@/components/markdown';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { Sheet } from '@/components/sheet';
import { T } from '@/components/text';
import { CLI, reinstallCli } from '@/data/agent-clis';
import { fetchLatestRelease, isNewer, type CliId, type LatestRelease } from '@/lib/agent-cli-updates';
import { runJob } from '@/lib/linux-job';
import { useSettings } from '@/store/settings';
import { Spinner } from '@/components/spinner';

const ROWS: { id: CliId; label: string }[] = [
  { id: 'codex', label: 'Codex' },
  { id: 'opencode', label: 'OpenCode' },
  { id: 'agy', label: 'Antigravity' },
];

export default function AgentesCliScreen() {
  const share = useSettings((s) => s.modelAccess) === 'all' && hasAllFilesAccess();
  const [latest, setLatest] = useState<Record<CliId, LatestRelease | null | undefined>>({ codex: undefined, opencode: undefined, agy: undefined });
  const [notes, setNotes] = useState<{ label: string; body: string } | null>(null);
  const [busy, setBusy] = useState<CliId | null>(null);

  const check = () => {
    setLatest({ codex: undefined, opencode: undefined, agy: undefined });
    for (const row of ROWS) void fetchLatestRelease(row.id).then((r) => setLatest((s) => ({ ...s, [row.id]: r })));
  };
  useEffect(check, []);

  const reinstall = async (id: CliId) => {
    if (busy) return;
    setBusy(id);
    try {
      const { code, output } = await runJob(reinstallCli(id), share, `Reinstalando ${id}…`);
      if (code !== 0) Alert.alert('No se pudo reinstalar', output.split('\n').slice(-6).join(' ').slice(0, 200));
      else Alert.alert('Listo', `Quedó en la versión ${CLI[id].version}, la que trae esta app.`);
    } catch (e) {
      Alert.alert('No se pudo', e instanceof Error ? e.message : 'Inténtalo otra vez.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen>
      <BackHeader title="Agentes del Taller" subtitle="Versión instalada y si hay una más nueva en GitHub" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
        <Glass raised style={{ borderRadius: 20, padding: 14, gap: 6 }}>
          <T size={13}>
            Por seguridad, cada versión de Codex, OpenCode y Antigravity se revisa a mano (huella fijada) antes de incluirla en una
            actualización de PyroHorns: la app no instala sola «lo último» que haya en GitHub, solo avisa si existe.
          </T>
        </Glass>
        <View style={{ flexDirection: 'row' }}>
          <Pill small label="Comprobar de nuevo" icon="search" onPress={check} />
        </View>
        <SectionLabel>Versión instalada (la que trae esta app)</SectionLabel>
        <Group>
          {ROWS.map((row, i) => {
            const rel = latest[row.id];
            const newer = rel && isNewer(rel.tag, CLI[row.id].version);
            return (
              <Item
                key={row.id}
                first={i === 0}
                icon="chip"
                title={row.label}
                subtitle={
                  rel === undefined
                    ? `v${CLI[row.id].version} · comprobando…`
                    : rel === null
                      ? `v${CLI[row.id].version} · no se pudo comprobar en GitHub`
                      : newer
                        ? `v${CLI[row.id].version} · hay v${rel.tag.replace(/^(rust-)?v/, '')} nueva`
                        : `v${CLI[row.id].version} · es la última`
                }
                end={
                  <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                    {rel === undefined ? <Spinner /> : null}
                    {newer ? <Pill small label="Notas" onPress={() => setNotes({ label: row.label, body: rel.body })} /> : null}
                    <Pill small label={busy === row.id ? 'Reinstalando…' : 'Reinstalar'} onPress={() => void reinstall(row.id)} />
                  </View>
                }
              />
            );
          })}
        </Group>
      </ScrollView>
      <Sheet open={!!notes} onClose={() => setNotes(null)}>
        <View style={{ padding: 12, gap: 10 }}>
          <T weight="semibold">{`Notas de la versión · ${notes?.label ?? ''}`}</T>
          <ScrollView style={{ maxHeight: 420 }}>
            <Markdown text={notes?.body.slice(0, 4000) || 'Sin notas de la versión.'} />
          </ScrollView>
        </View>
      </Sheet>
    </Screen>
  );
}
