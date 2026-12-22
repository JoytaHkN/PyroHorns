import { addAgentListener, agentRunning, agentStart, agentStop } from '@pyrohorns/llama/src/terminal';
import { useEffect, useRef, useState } from 'react';
import { ScrollView } from 'react-native';
import { Glass } from '@/components/glass';
import { Group, Item, SectionLabel } from '@/components/list';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { keepWorking } from '@/lib/background';
import { desktop } from '@/lib/desktop';
import { diag } from '@/lib/diag-log';
import { errorLines, FOTO_TOOLS, fotoLine, PHONE_IN, PHONE_OUT, runScript, toolOf, toolPort, toolUrl, type FotoTool } from '@/lib/fotos-pro';
import { JOB_PREFIX } from '@/lib/linux-job';
import { errorSummary } from '@/lib/log';
import { unloadLlamaModel } from '@/providers/llama';
import { useLocalServers } from '@/store/local-servers';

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
  const [error, setError] = useState('');
  const [equipo, setEquipo] = useState('');
  const busy = useRef(false);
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
    busy.current = false;
    if (tool) {
      agentStop(idOf(tool));
      useLocalServers.getState().unregister(idOf(tool));
    }
    end();
    setTool(null);
    setStatus('');
  };

  const start = async (key: FotoTool) => {
    // Con una herramienta en marcha, otro toque no la reinicia (relanzaba el script varias veces seguidas).
    if (busy.current) return;
    busy.current = true;
    const id = idOf(key);
    if (agentRunning(id)) agentStop(id);
    end();
    setEquipo('');
    setTool(key);
    setError('');
    setStatus('Preparando… (la primera vez descarga modelos y puede tardar mucho)');
    // Los modelos de fotos piden varios GB: el del chat se descarga antes para no quedarse sin memoria.
    if (key !== 'orientacion') await unloadLlamaModel().catch(() => {});
    done.current = keepWorking(`Fotos pro: ${toolOf(key).title}`, '', { notify: !toolOf(key).serves });
    const tail: string[] = [];
    const listener = addAgentListener((e) => {
      if (e.id !== id) return;
      if (e.line === undefined) {
        listener.remove();
        busy.current = false;
        setStatus('');
        // El error de verdad (traceback de Python, fallo de git…) llega aparte, en `e.error` (stderr).
        const why = errorLines(e.error, tail);
        if (e.exit && e.exit !== 130) setError(`${why || 'Sin detalle.'}\n(código ${e.exit})`);
        else if (!toolOf(key).serves) setStatus(`Listo. Revisa ${PHONE_OUT}`);
        useLocalServers.getState().unregister(id);
        done.current?.();
        done.current = null;
        diag('fotos_pro', 'fin', { tool: key, code: e.exit ?? 0, ...(e.exit && e.exit !== 130 ? { error: why.replace(/\s+/g, ' ').slice(-500) } : {}) });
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
        // La página se ve dentro de la app (vista local compartida); el botón flotante queda mientras siga encendida.
        setStatus('Abriendo la página…');
        useLocalServers.getState().register(id, toolOf(key).title, ev.url, true);
        void answers(ev.url).then((ok) => {
          if (ok) setStatus('Encendida. Si cierras la vista, toca «Ver» para volver.');
          else setError('El servidor no respondió.');
        });
      }
    });
    stop.current = () => listener.remove();
    try {
      await agentStart(id, runScript(key, { base: '$HOME/fotos-pro', entrada: PHONE_IN, salida: PHONE_OUT }), true);
    } catch (e) {
      busy.current = false;
      setError(errorSummary(e));
      end();
    }
  };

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
            {tool && toolOf(tool).serves ? <Pill small label="Ver" onPress={() => useLocalServers.getState().show(idOf(tool))} /> : null}
            <Pill small label="Detener" onPress={halt} />
          </Glass>
        ) : null}
        {tool && toolPort(tool) ? <T size={10} tone="muted">{`Servidor local ${toolUrl(tool)}`}</T> : null}
      </ScrollView>
    </Screen>
  );
}
