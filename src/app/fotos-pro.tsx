import { addAgentListener, agentRunning, agentStart, agentStop } from '@pyrohorns/llama/src/terminal';
import { useEffect, useRef, useState, type ComponentType } from 'react';
import { ScrollView, View } from 'react-native';
import { WebView as NativeWebView } from 'react-native-webview';
import { Glass } from '@/components/glass';
import { Group, Item, SectionLabel } from '@/components/list';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { keepWorking } from '@/lib/background';
import { desktop } from '@/lib/desktop';
import { diag } from '@/lib/diag-log';
import { FOTO_TOOLS, fotoLine, PHONE_IN, PHONE_OUT, runScript, toolOf, toolPort, toolUrl, type FotoTool } from '@/lib/fotos-pro';
import { JOB_PREFIX } from '@/lib/linux-job';
import { errorSummary } from '@/lib/log';

const WebView = NativeWebView as unknown as ComponentType<Record<string, unknown>>;
const idOf = (tool: FotoTool) => `${JOB_PREFIX}fotos-pro:${tool}`;

async function answers(url: string): Promise<boolean> {
  for (let i = 0; i < 120; i++) {
    try {
      await fetch(url, { method: 'HEAD' });
      return true;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
  return false;
}

/** Quitar marcas de agua y cambiar la orientación de fotos con herramientas abiertas (en el Linux de la app o en tu PC). */
export default function FotosPro() {
  const [tool, setTool] = useState<FotoTool | null>(null);
  const [status, setStatus] = useState('');
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [equipo, setEquipo] = useState('');
  const stop = useRef<(() => void) | null>(null);
  const done = useRef<(() => void) | null>(null);

  const end = () => {
    stop.current?.();
    stop.current = null;
    done.current?.();
    done.current = null;
  };
  useEffect(() => end, []);

  const halt = () => {
    if (tool) agentStop(idOf(tool));
    end();
    setTool(null);
    setUrl(null);
    setStatus('');
  };

  const start = async (key: FotoTool) => {
    const id = idOf(key);
    if (agentRunning(id)) agentStop(id);
    end();
    setTool(key);
    setUrl(null);
    setError('');
    setStatus('Preparando… (la primera vez descarga modelos y puede tardar mucho)');
    done.current = keepWorking(`Fotos pro: ${toolOf(key).title}`, '', { notify: !toolOf(key).serves });
    const tail: string[] = [];
    const listener = addAgentListener((e) => {
      if (e.id !== id) return;
      if (e.line === undefined) {
        listener.remove();
        setStatus('');
        if (e.exit && e.exit !== 130) setError(tail.slice(-6).join('\n') || `Terminó con código ${e.exit}.`);
        else if (!toolOf(key).serves) setStatus(`Listo. Revisa ${PHONE_OUT}`);
        setUrl(null);
        done.current?.();
        done.current = null;
        diag('fotos_pro', 'fin', { tool: key, code: e.exit ?? 0 });
        return;
      }
      tail.push(e.line);
      if (tail.length > 30) tail.shift();
      const ev = fotoLine(e.line);
      if (!ev) return;
      if (ev.kind === 'installing') setStatus(`Instalando ${ev.what} (solo la primera vez)…`);
      else if (ev.kind === 'device') setEquipo(ev.device === 'cuda' ? 'GPU NVIDIA' : 'procesador (sin GPU)');
      else if (ev.kind === 'working') setStatus('Procesando las fotos de la carpeta de entrada…');
      else if (ev.kind === 'ready') {
        setStatus('Abriendo la página…');
        void answers(ev.url).then((ok) => {
          if (ok) {
            setUrl(ev.url);
            setStatus('');
          } else setError('El servidor no respondió.');
        });
      }
    });
    stop.current = () => listener.remove();
    try {
      await agentStart(id, runScript(key, { base: '$HOME/fotos-pro', entrada: PHONE_IN, salida: PHONE_OUT }), true);
    } catch (e) {
      setError(errorSummary(e));
      end();
    }
  };

  if (url && tool) {
    return (
      <Screen>
        <BackHeader title={toolOf(tool).title} subtitle={`Guarda el resultado desde la página; salidas en ${PHONE_OUT}`} />
        <View style={{ flex: 1 }}>
          <WebView source={{ uri: url }} style={{ flex: 1 }} originWhitelist={['http://127.0.0.1*']} javaScriptEnabled domStorageEnabled setSupportMultipleWindows={false} allowFileAccess />
        </View>
        <View style={{ padding: 10 }}>
          <Pill small label="Cerrar y apagar" onPress={halt} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <BackHeader title="Fotos pro" subtitle="Quitar marcas de agua y cambiar la orientación" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }}>
        <Glass style={{ borderRadius: 18, padding: 12, gap: 4 }}>
          <T size={13} weight="semibold">Herramientas abiertas, en tu teléfono o en tu PC Linux</T>
          <T size={12} tone="muted">
            En el teléfono corren en el Linux de la app, solo con procesador: la primera instalación baja varios GB y cada foto tarda. Con GPU NVIDIA en el PC va mucho más rápido.
            Rellenar o ampliar una foto inventa píxeles nuevos: lo que no se toca queda igual, pero lo rellenado no es «original».
          </T>
        </Glass>
        {desktop ? (
          <Glass style={{ borderRadius: 18, padding: 12, gap: 6 }}>
            <T size={13} weight="semibold">En este equipo</T>
            <T size={12} tone="muted">Abre una terminal en la carpeta de PyroHorns y ejecuta (instala la primera vez; usa tu GPU NVIDIA si hay):</T>
            {FOTO_TOOLS.map((t) => (
              <T key={t.key} size={12} selectable style={{ fontFamily: 'monospace' }}>{`bash kubuntu/fotos-pro.sh ${t.key}`}</T>
            ))}
            <T size={11} tone="muted">Fotos en ~/FotosPro/entrada y resultados en ~/FotosPro/salida.</T>
          </Glass>
        ) : (
          <>
            <SectionLabel>Elige una herramienta</SectionLabel>
            <Group>
              {FOTO_TOOLS.map((t, i) => (
                <Item key={t.key} first={i === 0} icon="chip" title={t.title} subtitle={`${t.what}\n${t.privacy}`} onPress={() => void start(t.key)} />
              ))}
            </Group>
            <T size={11} tone="muted">{`Para «Quitar marcas» y «Ampliar», pon las fotos en ${PHONE_IN} (hace falta «Todo el almacenamiento»). Resultados en ${PHONE_OUT}.`}</T>
          </>
        )}
        {tool ? (
          <Glass style={{ borderRadius: 18, padding: 12, gap: 6 }}>
            <T size={13} weight="semibold">{toolOf(tool).title}</T>
            {status ? <T size={12} tone="muted">{status}</T> : null}
            {equipo ? <T size={11} tone="muted">{`Usando: ${equipo}`}</T> : null}
            {error ? <T size={12} style={{ color: '#E5484D' }}>{error}</T> : null}
            <Pill small label="Detener" onPress={halt} />
          </Glass>
        ) : null}
        {tool && toolPort(tool) ? <T size={10} tone="muted">{`Servidor local ${toolUrl(tool)}`}</T> : null}
      </ScrollView>
    </Screen>
  );
}
