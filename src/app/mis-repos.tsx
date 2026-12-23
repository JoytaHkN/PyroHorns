/**
 * Gestión de repositorios de GitHub: cargar la lista, clonar uno a uno o clonar todos de una vez.
 * Accesible desde Ajustes. Los repos se guardan en /workspace/repos dentro del Debian de la app.
 */
import { linuxState, terminalQueue } from '@pyrohorns/llama/src/terminal';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Group, Item, ProgressBar, SectionLabel } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { runJob } from '@/lib/linux-job';
import { errorSummary } from '@/lib/log';
import {
  GITHUB_DEVICE_URL,
  GITHUB_LOGIN,
  cloneAllScript,
  cloneScript,
  cloneSource,
  jobStep,
  listReposScript,
  parseRepos,
  type JobStep,
} from '@/lib/projects';
import { usePalette } from '@/theme/use-palette';
import { Alert } from '@/components/dialog';

export default function MisRepos() {
  const pal = usePalette();
  const state = linuxState('debian');
  const [repos, setRepos] = useState<{ nameWithOwner: string; isPrivate: boolean }[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [step, setStep] = useState<JobStep | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState('');

  const job = async (title: string, script: string, ok: string): Promise<string | null> => {
    if (busy) return null;
    setBusy(title);
    setStep(null);
    setMessage(null);
    setFailed(false);
    try {
      const { code, output } = await runJob(script, false, title, (line) => {
        const next = jobStep(line);
        if (next) setStep(next);
      });
      setFailed(code !== 0);
      setMessage(code === 0 ? ok || null : `Código ${code}.\n${output.split('\n').slice(-6).join('\n')}`);
      return code === 0 ? output : null;
    } catch (e) {
      setFailed(true);
      setMessage(e instanceof Error ? e.message : errorSummary(e));
      return null;
    } finally {
      setBusy(null);
    }
  };

  const listRepos = async () => {
    const output = await job('Leyendo tus repositorios de GitHub…', listReposScript(), '');
    if (output !== null) setRepos(parseRepos(output));
  };

  const clone = (nameWithOwner: string) => {
    const source = cloneSource(nameWithOwner);
    if (!source) return;
    void job(`Clonando ${source.name}…`, cloneScript(source.url, source.name), `Clonado: ${source.name}`);
  };

  const login = () => {
    terminalQueue('debian#github', `${GITHUB_LOGIN}\r`);
    router.push({ pathname: '/terminal/[kind]', params: { kind: 'debian', session: 'github' } });
  };

  const visible = repos.filter((r) => r.nameWithOwner.toLowerCase().includes(filter.trim().toLowerCase()));
  const target = filter.trim() ? visible : repos;

  const cloneAll = () => {
    if (!target.length) return Alert.alert('Sin repos', 'Primero toca «Cargar mis repos» para ver la lista.');
    void job(
      `Clonando ${target.length} repositorios…`,
      cloneAllScript(target),
      `Listo: ${target.length} repos procesados (los que ya existían se omitieron).`,
    );
  };

  const field = { borderWidth: 1, borderColor: pal.line, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, color: pal.ink };

  return (
    <Screen keyboard>
      <BackHeader title="Mis repositorios" subtitle="Copia de GitHub en el teléfono" />
      {busy || message ? (
        <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}>
          <Group>
            <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 }}>
              {busy ? <ActivityIndicator size="large" color={pal.ink} /> : <T size={26}>{failed ? '⚠️' : '✅'}</T>}
              <View style={{ flex: 1, gap: 4 }}>
                <T weight="semibold" size={15}>{busy ?? (failed ? 'No se pudo' : 'Listo')}</T>
                {busy ? (
                  <>
                    <T size={12} tone="muted">
                      {step ? `${step.label}${step.detail ? ` · ${step.detail}` : ''}` : 'Empezando…'}
                    </T>
                    {step?.value !== undefined ? <ProgressBar value={step.value} /> : null}
                  </>
                ) : (
                  <T size={12} tone="muted">{message}</T>
                )}
              </View>
              {busy ? null : (
                <Pressable onPress={() => setMessage(null)} accessibilityRole="button" accessibilityLabel="Cerrar aviso" hitSlop={12}>
                  <T size={16} tone="muted">✕</T>
                </Pressable>
              )}
            </View>
          </Group>
        </View>
      ) : null}
      <ScrollView contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {!state.installed ? (
          <>
            <T tone="muted">Hace falta Debian instalado (Explorar → Terminal) y sesión de GitHub para usar esta pantalla.</T>
            <Group>
              <Item first icon="chat" title="Conectar GitHub" subtitle="Una vez: sigue los pasos en la terminal" onPress={login} />
              <Item icon="note" title="Abrir github.com/login/device" subtitle={GITHUB_DEVICE_URL} onPress={() => void Linking.openURL(GITHUB_DEVICE_URL)} />
            </Group>
          </>
        ) : (
          <>
            <Group>
              <Item
                first
                icon="search"
                title="Cargar mis repos"
                subtitle="Lee la lista completa desde GitHub (hasta 300)"
                onPress={() => void listRepos()}
              />
              {repos.length ? (
                <Item
                  icon="down"
                  title={target.length < repos.length ? `Clonar estos ${target.length} repos filtrados` : `Clonar todos mis repos (${repos.length})`}
                  subtitle="Los que ya están en el teléfono se omiten; los errores no detienen el resto"
                  onPress={cloneAll}
                />
              ) : null}
              <Item icon="chat" title="Conectar GitHub" subtitle="Una vez: sigue los pasos en la terminal" onPress={login} />
              <Item icon="note" title="Abrir github.com/login/device" subtitle={GITHUB_DEVICE_URL} onPress={() => void Linking.openURL(GITHUB_DEVICE_URL)} />
            </Group>
            {repos.length ? (
              <>
                <SectionLabel>{`${repos.length} repositorios`}</SectionLabel>
                {repos.length > 8 ? (
                  <TextInput
                    value={filter}
                    onChangeText={setFilter}
                    placeholder="Buscar repositorio"
                    placeholderTextColor={pal.muted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={field}
                  />
                ) : null}
                <Group>
                  {visible.map((r, i) => (
                    <Item
                      key={r.nameWithOwner}
                      first={i === 0}
                      icon="folder"
                      title={r.nameWithOwner}
                      subtitle={r.isPrivate ? 'privado' : 'público'}
                      onPress={() => clone(r.nameWithOwner)}
                    />
                  ))}
                </Group>
              </>
            ) : null}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
