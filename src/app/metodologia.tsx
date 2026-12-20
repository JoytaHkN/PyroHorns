/** Metodología común del Taller: mapa del proyecto, Understand Anything y proxy gratuito para todos los agentes. Todo apagado por defecto. */
import { hasAllFilesAccess } from '@pyrohorns/llama';
import { Switch } from 'heroui-native';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { TextField } from '@/components/finanzas/ui';
import { Glass } from '@/components/glass';
import { Group, Item, SectionLabel } from '@/components/list';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { runJob } from '@/lib/linux-job';
import { GRAPHIFY_VERSION } from '@/lib/graphify';
import { UNDERSTAND, understandInstallScript, type MethodStatus } from '@/lib/metodologia';
import { deleteProxyKey, getProxyKey, saveProxyKey } from '@/lib/metodologia-key';
import { applyMethodology, confirmMethodology, methodologyStatus, removeMethodology, updateMap } from '@/lib/metodologia-run';
import { useSettings } from '@/store/settings';

const AGENTS: { name: string; how: string }[] = [
  { name: 'Claude Code', how: 'Lee CLAUDE.md (que importa AGENTS.md) y recibe el aviso de Graphify antes de buscar o leer archivos.' },
  { name: 'Codex, OpenCode y Antigravity', how: 'Leen el bloque de AGENTS.md y preguntan al mapa con graphify query.' },
  { name: 'Nube (API)', how: 'Recibe la regla en su instrucción y una herramienta graph_query para consultar el mapa.' },
  { name: 'Agente local (teléfono o Mi PC)', how: 'Recibe la regla en su instrucción y la herramienta graph_query, igual que la Nube (API); sin probar en el móvil.' },
];

export default function MetodologiaScreen() {
  const { path = '', name = '' } = useLocalSearchParams<{ path?: string; name?: string }>();
  const share = useSettings((s) => s.modelAccess) === 'all' && hasAllFilesAccess();
  const m = useSettings((s) => s.methodology);
  const setM = useSettings((s) => s.setMethodology);
  const applied = useSettings((s) => (path ? s.methodProjects.includes(path) : false));
  const [busy, setBusy] = useState<string | null>(null);
  const [proxyUrl, setProxyUrl] = useState(m.proxyUrl);
  const [proxyKey, setProxyKey] = useState('');
  const [hasKey, setHasKey] = useState(false);

  useEffect(() => {
    void getProxyKey().then((k) => setHasKey(Boolean(k)), () => {});
  }, []);

  const fail = (title: string, e: unknown) => Alert.alert(title, e instanceof Error ? e.message : 'Inténtalo otra vez.');

  const toggleUnderstand = (on: boolean) => {
    if (!on) return setM({ understand: false });
    Alert.alert(
      'Entender este proyecto (Understand Anything)',
      'Se instala en el Debian de la app en una versión revisada (huella fijada). Después, /understand gasta modelo en el primer análisis: pídelo solo cuando lo necesites.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Instalar',
          onPress: () => {
            setBusy('understand');
            runJob(understandInstallScript(), share, 'Instalando Understand Anything…')
              .then(({ code, output }) => {
                if (code === 0) setM({ understand: true });
                else Alert.alert('No se pudo instalar', output.split('\n').slice(-6).join('\n'));
              })
              .catch((e: unknown) => fail('No se pudo instalar', e))
              .finally(() => setBusy(null));
          },
        },
      ],
    );
  };

  const [status, setStatus] = useState<MethodStatus | null>(null);
  const refresh = () => {
    if (!path) return;
    methodologyStatus(path, share).then(setStatus, () => setStatus(null));
  };
  useEffect(refresh, [path, applied]);

  const apply = () =>
    confirmMethodology(name || path.split('/').filter(Boolean).pop() || path, () => {
      setBusy('apply');
      applyMethodology(path, share)
        .then(({ ok, output }) => Alert.alert(ok ? 'Listo' : 'No se pudo aplicar', ok ? `La metodología quedó en ${name || path}.` : output))
        .catch((e: unknown) => fail('No se pudo aplicar', e))
        .finally(() => {
          setBusy(null);
          refresh();
        });
    });

  const refreshMap = () => {
    setBusy('map');
    updateMap(path, share)
      .then(({ ok, output }) => Alert.alert(ok ? 'Mapa actualizado' : 'No se pudo actualizar el mapa', ok ? 'El mapa se rehízo con el estado actual del proyecto.' : output))
      .catch((e: unknown) => fail('No se pudo actualizar el mapa', e))
      .finally(() => {
        setBusy(null);
        refresh();
      });
  };

  const remove = () => {
    setBusy('remove');
    removeMethodology(path, share)
      .then(({ ok, output }) => Alert.alert(ok ? 'Quitada' : 'No se pudo quitar', ok ? 'Se quitó el bloque de AGENTS.md y los avisos de Graphify.' : output))
      .catch((e: unknown) => fail('No se pudo quitar', e))
      .finally(() => setBusy(null));
  };

  const saveProxy = async () => {
    try {
      const url = proxyUrl.trim();
      if (url && !/^https?:\/\/\S+$/.test(url)) return Alert.alert('Dirección no válida', 'Debe empezar por http:// o https://.');
      setM({ proxyUrl: url });
      if (proxyKey.trim()) {
        await saveProxyKey(proxyKey);
        setHasKey(true);
        setProxyKey('');
      } else if (!url) {
        await deleteProxyKey();
        setHasKey(false);
      }
      Alert.alert('Guardado', url ? 'Claude Code usará ese proxy en las próximas sesiones del Taller.' : 'Claude Code vuelve a usar tu cuenta.');
    } catch (e) {
      fail('No se pudo guardar', e);
    }
  };

  return (
    <Screen keyboard>
      <BackHeader title="Metodología" subtitle="Una sola forma de trabajar para todos los agentes" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }} keyboardShouldPersistTaps="handled">
        <Glass raised style={{ borderRadius: 20, padding: 14, gap: 6 }}>
          <T size={13}>
            Todo está apagado por defecto y no toca ningún proyecto hasta que lo actives. Al aplicarla, el proyecto recibe un bloque en AGENTS.md
            (con marcas, se puede quitar) y un mapa local que se rehace en cada commit. El mapa (`graphify-out/`) no entra en tus commits, pero `AGENTS.md`, `CLAUDE.md`, `.claude/` y `.gitattributes` sí aparecerán como cambios.
          </T>
        </Glass>

        <SectionLabel>Opciones</SectionLabel>
        <Group>
          <Item
            first
            icon="chip"
            title="Mapa del proyecto siempre activo"
            subtitle="Graphify: mapa local del código, sin modelo ni costo. Se aplica al abrir un proyecto en el Taller."
            end={<Switch isSelected={m.map} onSelectedChange={(map) => setM({ map })} />}
          />
          <Item
            icon="chip"
            title="Entender bajo demanda"
            subtitle={busy === 'understand' ? 'Instalando…' : 'Understand Anything: explicaciones y panel. El primer análisis gasta modelo.'}
            end={<Switch isSelected={m.understand} isDisabled={busy === 'understand'} onSelectedChange={toggleUnderstand} />}
          />
        </Group>

        {path ? (
          <>
            <SectionLabel>{`Este proyecto${name ? `: ${name}` : ''}`}</SectionLabel>
            <Group>
              <Item first icon="chip" title={applied ? 'Metodología aplicada' : 'Metodología sin aplicar'} subtitle={path}>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                  <Pill small primary label={applied ? 'Volver a aplicar' : 'Aplicar a este proyecto'} onPress={busy || !(m.map || m.understand) ? undefined : apply} />
                  {applied ? <Pill small label="Quitar" onPress={busy ? undefined : remove} /> : null}
                  {applied && m.map ? <Pill small label={busy === 'map' ? 'Actualizando…' : 'Actualizar mapa'} onPress={busy ? undefined : refreshMap} /> : null}
                </View>
                {status ? (
                  <View style={{ marginTop: 8, gap: 2 }}>
                    <T size={11} tone="muted">{`Bloque en AGENTS.md (Codex, OpenCode, Antigravity): ${status.block ? 'sí' : 'no'}`}</T>
                    <T size={11} tone="muted">{`CLAUDE.md importa AGENTS.md (Claude Code): ${status.claude ? 'sí' : 'no'}`}</T>
                    <T size={11} tone="muted">{`Hook de git que rehace el mapa: ${status.hook ? 'instalado' : 'no instalado'}`}</T>
                    <T size={11} tone="muted">{`Mapa: ${status.graph ? new Date(status.graph * 1000).toLocaleString('es') : 'aún no existe'}`}</T>
                    <T size={11} tone="muted">{`Versiones fijadas: Graphify ${GRAPHIFY_VERSION} · Understand Anything ${UNDERSTAND.commit.slice(0, 7)}`}</T>
                    {!status.graphify && m.map ? <T size={11} tone="muted">Graphify no está instalado en el Debian de la app.</T> : null}
                  </View>
                ) : null}
                {!(m.map || m.understand) ? <T size={11} tone="muted">Activa al menos una opción para poder aplicarla.</T> : null}
              </Item>
            </Group>
          </>
        ) : (
          <T size={11} tone="muted">Para aplicarla a un proyecto, ábrelo en el Taller y entra desde su panel → «Metodología».</T>
        )}

        <SectionLabel>Cómo la recibe cada agente</SectionLabel>
        <Group>
          {AGENTS.map((a, i) => (
            <Item key={a.name} first={i === 0} icon="chip" title={a.name} subtitle={a.how} />
          ))}
        </Group>

        <SectionLabel>Claude Code con un proxy gratuito (opcional)</SectionLabel>
        <Glass raised style={{ borderRadius: 20, padding: 14, gap: 10 }}>
          <T size={12} tone="muted">
            Para usar Claude Code con un servidor compatible con Anthropic (por ejemplo FreeLLMAPI en tu PC). No son modelos Claude: son los que ese
            servidor reparta, con sus límites. Tu código pasa por ese servidor y por sus proveedores. Déjalo vacío para usar tu cuenta.
          </T>
          <TextField value={proxyUrl} onChange={setProxyUrl} label="Dirección" placeholder="http://192.168.1.10:3001" autoCapitalize="none" autoCorrect={false} />
          <TextField value={proxyKey} onChange={setProxyKey} label={hasKey ? 'Clave (ya guardada; escribe una nueva para cambiarla)' : 'Clave'} placeholder="clave del proxy" secureTextEntry autoCapitalize="none" />
          <View style={{ flexDirection: 'row' }}>
            <Pill small primary label="Guardar" onPress={() => void saveProxy()} />
          </View>
        </Glass>
        <T size={11} tone="muted">Solo se aplica a Claude Code. Codex, OpenCode y Antigravity siguen con su cuenta; la Nube (API) ya tiene sus propios proveedores.</T>
      </ScrollView>
    </Screen>
  );
}
