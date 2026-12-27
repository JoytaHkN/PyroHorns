import { addAgentListener, agentRunning, agentStart, agentStop, linuxRun } from '@pyrohorns/llama/src/terminal';
import { hasAllFilesAccess } from '@pyrohorns/llama';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Chip, Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { TextField } from '@/components/finanzas/ui';
import { LOCAL_MODELS, canChat } from '@/data/models';
import { keepWorking } from '@/lib/background';
import { serverJobId } from '@/lib/model-servers-stop';
import { diag } from '@/lib/diag-log';
import { runJob } from '@/lib/linux-job';
import { errorLines } from '@/lib/fotos-pro';
import { errorSummary } from '@/lib/log';
import { locateModel } from '@/lib/native';
import { debianModelPath, isModelName, llamaInstallScript, llamaServeScript, ollamaInstallScript, ollamaPullScript, ollamaServeScript, serverLine, SERVER_INFO, type ServerKind } from '@/lib/model-servers';
import { opencodeProxyConfig } from '@/lib/opencode-proxy';
import { unloadLlamaModel } from '@/providers/llama';
import { useModelServers } from '@/store/model-servers';
import { useSettings } from '@/store/settings';

const idOf = serverJobId;
/**
 * P108: «Servidor de modelos encendido» en el aviso de trabajo mientras el servidor corre, aunque se salga de esta pantalla (antes se
 * soltaba al salir y Android podía frenarlo con la pantalla apagada). Se suelta cuando su proceso termina (Apagar, error o cierre).
 */
const serverHolds = new Map<ServerKind, () => void>();
const releaseServer = (kind: ServerKind) => {
  serverHolds.get(kind)?.();
  serverHolds.delete(kind);
};
const CONTEXTS = [4096, 8192, 16384];
const CHECK: Record<ServerKind, string> = {
  llama: '[ -x "$HOME/servidores-modelos/llama/llama-server" ] && echo si || echo no',
  ollama: '[ -x "$HOME/servidores-modelos/ollama/bin/ollama" ] && echo si || echo no',
};

/** Servidores de modelos locales (llama.cpp y Ollama) que cualquier agente puede usar, sin tocar lo que ya hace OpenCode. */
export default function ServidoresModelos() {
  const running = useModelServers((s) => s.running);
  const [installed, setInstalled] = useState<Record<ServerKind, boolean | null>>({ llama: null, ollama: null });
  const [busy, setBusy] = useState<ServerKind | null>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [model, setModel] = useState('');
  const [context, setContext] = useState(8192);
  const [ollamaName, setOllamaName] = useState('qwen2.5:3b');
  const setMethodology = useSettings((s) => s.setMethodology);

  const downloaded = LOCAL_MODELS.filter((m) => canChat(m) && locateModel(m.file) !== null);

  const refresh = async () => {
    for (const kind of ['llama', 'ollama'] as const) {
      const out = await linuxRun(CHECK[kind], false, 15).catch(() => 'no');
      setInstalled((cur) => ({ ...cur, [kind]: String(out).includes('si') }));
    }
  };
  useEffect(() => {
    void refresh();
  }, []);

  const install = async (kind: ServerKind) => {
    if (busy) return;
    setBusy(kind);
    setError('');
    const { code, output } = await runJob(kind === 'llama' ? llamaInstallScript() : ollamaInstallScript(), false, `Instalando ${SERVER_INFO[kind].title}…`);
    setBusy(null);
    if (code !== 0) setError(output.split('\n').slice(-6).join('\n'));
    void refresh();
  };

  const start = async (kind: ServerKind, script: string, name: string, ctx?: number) => {
    if (busy || agentRunning(idOf(kind))) return;
    setBusy(kind);
    setError('');
    setStatus('Encendiendo…');
    // Un modelo del chat ocupa memoria: se descarga antes de servir otro.
    await unloadLlamaModel().catch(() => {});
    releaseServer(kind);
    serverHolds.set(kind, keepWorking('Servidor de modelos encendido', '', { notify: false }));
    const tail: string[] = [];
    const id = idOf(kind);
    const listener = addAgentListener((e) => {
      if (e.id !== id) return;
      if (e.line === undefined) {
        listener.remove();
        useModelServers.getState().stop(kind);
        setBusy(null);
        setStatus('');
        if (e.exit && e.exit !== 143 && e.exit !== 130) setError(`${errorLines(e.error, tail) || 'Sin detalle.'}\n(código ${e.exit})`);
        releaseServer(kind);
        diag('servidores_modelos', 'fin', { kind, code: e.exit ?? 0 });
        return;
      }
      tail.push(e.line);
      if (tail.length > 30) tail.shift();
      const ev = serverLine(e.line);
      if (ev) {
        useModelServers.getState().start({ kind, baseURL: ev.ready, model: name, ...(ctx ? { context: ctx } : {}) });
        setBusy(null);
        setStatus('');
      }
    });
    try {
      await agentStart(id, script, true);
    } catch (e) {
      listener.remove();
      setBusy(null);
      setStatus('');
      setError(errorSummary(e));
      // Sin esto, el aviso «Servidor de modelos» y la CPU despierta quedaban hasta cerrar la app.
      releaseServer(kind);
    }
  };

  const startLlama = () => {
    const m = LOCAL_MODELS.find((x) => x.id === model);
    const host = m ? locateModel(m.file) : null;
    const path = host ? debianModelPath(host) : null;
    if (!m || !host) return Alert.alert('Elige un modelo', 'Descarga o elige uno de los modelos de tu teléfono.');
    if (!path || !hasAllFilesAccess()) return Alert.alert('Falta acceso', 'Debian solo ve los modelos con «Todo el almacenamiento» (se activa en Modelos).');
    void start('llama', llamaServeScript({ model: path, alias: m.id.replace(/[^\w.-]/g, '-'), context }), m.id.replace(/[^\w.-]/g, '-'), context);
  };

  const stop = (kind: ServerKind) => {
    agentStop(idOf(kind));
    useModelServers.getState().stop(kind);
  };

  const pull = async () => {
    if (busy || !isModelName(ollamaName.trim())) return Alert.alert('Nombre no válido', 'Por ejemplo: qwen2.5:3b');
    if (!running.some((r) => r.kind === 'ollama')) return Alert.alert('Enciende Ollama', 'Para bajar un modelo, primero enciende el servidor.');
    setBusy('ollama');
    const { code, output } = await runJob(ollamaPullScript(ollamaName.trim()), true, `Bajando ${ollamaName.trim()}…`);
    setBusy(null);
    if (code !== 0) setError(output.split('\n').slice(-6).join('\n'));
  };

  // Escribe los mismos campos que Metodologia (opencodeUrl/opencodeModel): el último en guardarse gana.
  // Esto es intencional: ambas pantallas apuntan al proxy de OpenCode, una con un servidor local y otra con uno externo.
  const forOpenCode = (kind: ServerKind) => {
    const r = running.find((x) => x.kind === kind);
    if (!r) return;
    if (!opencodeProxyConfig(r.baseURL, r.model, '')) return Alert.alert('No se pudo', 'El nombre del modelo no es válido para OpenCode.');
    setMethodology({ opencodeUrl: r.baseURL, opencodeModel: r.model });
    Alert.alert('Listo', 'OpenCode tendrá este modelo como «Proxy gratuito (PyroHorns)», además de los que ya tiene. Aplica la próxima vez que se inicie su servidor (apágalo y vuelve a abrirlo).');
  };

  return (
    <Screen>
      <BackHeader title="Servidores de modelos" subtitle="Un modelo local para varios agentes" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }}>
        <Glass style={{ borderRadius: 18, padding: 12, gap: 4 }}>
          <T size={13} weight="semibold">Un servidor, varios agentes</T>
          <T size={12} tone="muted">
            Corren dentro del Debian de la app, solo en este teléfono (127.0.0.1). Mientras uno esté encendido, aparece como modelo «Servidor local» en DeepSeek Harness, y con «Usar en OpenCode» se añade a OpenCode sin quitarle sus modelos. En el teléfono solo cabe un modelo grande a la vez: encender uno descarga el del chat.
          </T>
        </Glass>
        {(['llama', 'ollama'] as const).map((kind) => {
          const info = SERVER_INFO[kind];
          const on = running.find((r) => r.kind === kind);
          return (
            <Glass key={kind} style={{ borderRadius: 18, padding: 12, gap: 8 }}>
              <T size={14} weight="semibold">{info.title}</T>
              <T size={12} tone="muted">{info.what}</T>
              {installed[kind] === false ? <Pill small label={busy === kind ? 'Instalando…' : `Instalar (${info.megabytes} MB)`} onPress={() => void install(kind)} /> : null}
              {installed[kind] && !on && kind === 'llama' ? (
                <>
                  <T size={12} weight="semibold">Modelo</T>
                  {downloaded.length ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {downloaded.map((m) => <Chip key={m.id} label={`${model === m.id ? '✓ ' : ''}${m.name}`} soft={model !== m.id} onPress={() => setModel(m.id)} />)}
                    </View>
                  ) : (
                    <T size={12} tone="muted">No hay modelos descargados: bájalos en Modelos.</T>
                  )}
                  <T size={12} weight="semibold">Contexto</T>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {CONTEXTS.map((c) => <Chip key={c} label={`${context === c ? '✓ ' : ''}${c / 1024}K`} soft={context !== c} onPress={() => setContext(c)} />)}
                  </View>
                  <Pill small label={busy === kind ? 'Encendiendo…' : 'Encender'} onPress={startLlama} />
                </>
              ) : null}
              {installed[kind] && !on && kind === 'ollama' ? <Pill small label={busy === kind ? 'Encendiendo…' : 'Encender'} onPress={() => void start('ollama', ollamaServeScript(), ollamaName.trim() || 'modelo')} /> : null}
              {on ? (
                <>
                  <T size={12}>{`Encendido: ${on.baseURL} · ${on.model}`}</T>
                  {kind === 'ollama' ? (
                    <>
                      <TextField value={ollamaName} onChange={setOllamaName} label="Modelo de Ollama" placeholder="qwen2.5:3b" autoCapitalize="none" autoCorrect={false} />
                      <Pill small label={busy === kind ? 'Bajando…' : 'Bajar este modelo'} onPress={() => void pull()} />
                    </>
                  ) : null}
                  <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                    <Pill small label="Usar en OpenCode" onPress={() => forOpenCode(kind)} />
                    <Pill small label="Apagar" onPress={() => stop(kind)} />
                  </View>
                </>
              ) : null}
            </Glass>
          );
        })}
        {status ? <T size={12} tone="muted">{status}</T> : null}
        {error ? <T size={12} tone="error">{error}</T> : null}
      </ScrollView>
    </Screen>
  );
}
