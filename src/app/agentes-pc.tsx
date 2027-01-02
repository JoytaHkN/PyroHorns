/**
 * P108 (fase 2): «Agentes en este computador». Instala Claude Code y Codex (versión y huella fijadas), comprueba si tienen cuenta y abre su
 * inicio de sesión (el navegador). Solo en la app del computador con Linux o macOS. Los usa el Taller igual que en el teléfono.
 */
import { useCallback, useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { BackHeader, Screen } from '@/components/screen';
import { Group, Item, SectionLabel } from '@/components/list';
import { Alert } from '@/components/dialog';
import { T } from '@/components/text';
import { VERSIONES_PC, type AgentePc } from '@/data/agentes-pc';
import { agenteInstaladoPc, agentesPcDisponibles, estadoAgentesPc, guionEntrarPc, instalarAgentePc, tieneCuentaPc } from '@/lib/agentes-pc';
import { agentStart, agentStop, addAgentListener } from '@pyrohorns/llama/src/terminal';

const AGENTES: { id: AgentePc; titulo: string; nota: string }[] = [
  { id: 'claude', titulo: 'Claude Code', nota: 'Se baja del paquete oficial de Anthropic (licencia propia: no se guarda en el repositorio).' },
  { id: 'codex', titulo: 'Codex', nota: 'Se baja de la publicación oficial de OpenAI (Apache-2.0), con su ejecutor de comandos.' },
];

export default function AgentesPc() {
  const [estado, setEstado] = useState(estadoAgentesPc);
  const [cuentas, setCuentas] = useState<Partial<Record<AgentePc, boolean>>>({});
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [salida, setSalida] = useState('');
  const soporta = agentesPcDisponibles();

  const mirar = useCallback(() => {
    setEstado(estadoAgentesPc());
    for (const a of AGENTES) if (agenteInstaladoPc(a.id)) void tieneCuentaPc(a.id).then((t) => setCuentas((c) => ({ ...c, [a.id]: t })));
  }, []);
  useEffect(() => {
    mirar();
    const t = setInterval(mirar, 5000);
    return () => clearInterval(t);
  }, [mirar]);

  const instalar = (id: AgentePc) => {
    if (ocupado) return;
    setOcupado(`instalar-${id}`);
    setSalida('');
    void instalarAgentePc(id)
      .then((t) => setSalida(t.trim().split('\n').slice(-3).join('\n')))
      .catch((e: unknown) => Alert.alert('No se pudo instalar', e instanceof Error ? e.message : 'Inténtalo otra vez.'))
      .finally(() => {
        setOcupado(null);
        mirar();
      });
  };
  /** Abre el inicio de sesión del agente (el navegador) y muestra lo que cuenta hasta que termina. */
  const entrar = (id: AgentePc) => {
    if (ocupado) return;
    const proceso = `entrar-${id}`;
    setOcupado(proceso);
    setSalida('Abriendo el navegador…');
    const oy = addAgentListener((e) => {
      if (e.id !== proceso) return;
      if (e.line) setSalida((s) => `${s}\n${e.line}`.split('\n').slice(-6).join('\n'));
      if (e.exit !== undefined) {
        oy.remove();
        setOcupado(null);
        mirar();
      }
    });
    agentStart(proceso, guionEntrarPc(id), false).catch((e: unknown) => {
      oy.remove();
      setOcupado(null);
      Alert.alert('No se pudo abrir', e instanceof Error ? e.message : 'Inténtalo otra vez.');
    });
  };
  const cancelar = () => ocupado?.startsWith('entrar-') && agentStop(ocupado);

  return (
    <Screen>
      <BackHeader title="🤖 Agentes en este computador" subtitle={soporta ? 'Claude Code y Codex' : 'Solo en Linux y macOS'} />
      <ScrollView contentContainerStyle={{ gap: 10, padding: 12, paddingBottom: 32 }}>
        {!soporta ? (
          <Group>
            <Item first icon="spark" title="No disponible en este sistema" subtitle="Los agentes del equipo son para Linux y macOS. En Windows la app es un servidor de modelos." />
          </Group>
        ) : null}
        {soporta
          ? AGENTES.map((a) => {
              const instalado = agenteInstaladoPc(a.id);
              const viejo = !instalado && !!estado?.[a.id];
              return (
                <Group key={a.id}>
                  <SectionLabel>{a.titulo}</SectionLabel>
                  <Item
                    first
                    icon={instalado ? 'spark' : 'down'}
                    title={instalado ? `Instalado · ${estado?.versions[a.id]}` : ocupado === `instalar-${a.id}` ? 'Instalando…' : viejo ? `Actualizar a ${VERSIONES_PC[a.id]}` : `Instalar ${a.titulo}`}
                    subtitle={instalado ? `Versión fijada de esta app (${VERSIONES_PC[a.id]}). Toca para reinstalarla.` : `${a.nota} Versión ${VERSIONES_PC[a.id]}, con su huella comprobada.`}
                    onPress={() => instalar(a.id)}
                  />
                  {instalado ? (
                    <Item
                      icon="spark"
                      title={cuentas[a.id] ? 'Cuenta asociada' : ocupado === `entrar-${a.id}` ? 'Esperando el navegador…' : 'Iniciar sesión'}
                      subtitle={cuentas[a.id] ? 'Listo para usarlo en el Taller. Toca para cambiar de cuenta.' : 'Abre el navegador para entrar con tu cuenta.'}
                      onPress={() => entrar(a.id)}
                    />
                  ) : null}
                </Group>
              );
            })
          : null}
        {ocupado?.startsWith('entrar-') ? <T size={12} tone="muted" onPress={cancelar}>Cancelar el inicio de sesión</T> : null}
        {salida ? <T size={12} tone="muted">{salida}</T> : null}
      </ScrollView>
    </Screen>
  );
}
