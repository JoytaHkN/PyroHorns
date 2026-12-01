/** Búsqueda en internet (P53): con qué busca el globo y un probador para comparar las vías con la misma pregunta. */
import { Button, Input } from 'heroui-native';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Group, Item, PlasmaTag, SectionLabel } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { openUrl } from '@/components/markdown';
import { errorSummary } from '@/lib/log';
import { SEARCH_ENGINES, googleUrl } from '@/lib/search/engines';
import { searchResults } from '@/lib/search/sources';
import { useSettings } from '@/store/settings';

interface Trial {
  name: string;
  ms?: number;
  text: string;
}

export default function Search() {
  const engine = useSettings((s) => s.searchEngine);
  const { setSearchEngine } = useSettings.getState();
  const [question, setQuestion] = useState('');
  const [trials, setTrials] = useState<Trial[]>([]);
  const [busy, setBusy] = useState(false);

  // Una tras otra, para que cada tiempo sea el suyo.
  const compare = async () => {
    setBusy(true);
    setTrials([]);
    const listed = (via: 'exa' | 'ddg') => async () =>
      (await searchResults(via, question)).results.map((r, i) => `[${i + 1}] ${r.title}. ${r.snippet.slice(0, 200)}`).join('\n');
    const runs: [string, () => Promise<string>][] = [
      ['Exa (resultados, sin resumir)', listed('exa')],
      ['DuckDuckGo (resultados, sin resumir)', listed('ddg')],
      ['Automática (la que usa el globo)', async () => (await searchResults('auto', question)).via],
    ];
    for (const [name, run] of runs) {
      setTrials((t) => [...t, { name, text: 'Buscando…' }]);
      const started = Date.now();
      let text: string;
      try {
        text = await run();
      } catch (e) {
        text = `No pudo: ${e instanceof Error ? e.message : errorSummary(e)}`;
      }
      const ms = Date.now() - started;
      setTrials((t) => t.map((x) => (x.name === name ? { name, ms, text } : x)));
    }
    setBusy(false);
  };

  return (
    <Screen>
      <BackHeader title="Búsqueda en internet" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <SectionLabel>Con qué busca el globo</SectionLabel>
        <Group>
          {SEARCH_ENGINES.map((e, i) => (
            <Item
              key={e.id}
              first={i === 0}
              icon="globe"
              title={e.name}
              subtitle={e.detail}
              onPress={() => setSearchEngine(e.id)}
              end={engine === e.id ? <PlasmaTag>Elegido</PlasmaTag> : undefined}
            />
          ))}
        </Group>

        {/* Enviar la pregunta a una web solo al tocar el botón (S10): sin comparador en el visor web. */}
        <SectionLabel>Comparar</SectionLabel>
        <Input value={question} onChangeText={setQuestion} placeholder="Escribe una pregunta" accessibilityLabel="Pregunta para comparar" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Button isDisabled={busy || !question.trim()} onPress={() => void compare()}>
            <Button.Label>{busy ? 'Probando…' : 'Probar las vías'}</Button.Label>
          </Button>
          <Button variant="ghost" isDisabled={!question.trim()} onPress={() => openUrl(googleUrl(question))}>
            <Button.Label>Abrir en Google</Button.Label>
          </Button>
        </View>
        {trials.map((t) => (
          <Group key={t.name}>
            <View style={{ padding: 12, gap: 6 }}>
              <T weight="semibold">
                {t.name}
                {t.ms !== undefined ? ` · ${(t.ms / 1000).toFixed(1)} s` : ''}
              </T>
              <T size={13} selectable>
                {t.text.slice(0, 900)}
              </T>
            </View>
          </Group>
        ))}
      </ScrollView>
    </Screen>
  );
}
