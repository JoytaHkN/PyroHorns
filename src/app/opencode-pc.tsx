/**
 * P101: «OpenCode en este computador». Instala OpenCode (binario oficial, con su huella), lo enciende por cuenta, guarda la llave de
 * opencode.ai (cifrada con el llavero del sistema) y enseña el uso y el presupuesto de OpenCode Go. Solo en la app del computador.
 */
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { BackHeader, Screen } from '@/components/screen';
import { Group, Item, SectionLabel } from '@/components/list';
import { Alert } from '@/components/dialog';
import { T } from '@/components/text';
import { UsoOpenCodeGo } from '@/components/uso-opencode-go';
import { olvidarLlavePago, refreshOpenCodeModels, stopOpenCodeServer } from '@/lib/opencode-local';
import { borrarLlaveOpenCodePc, guardarLlaveOpenCodePc, infoOpenCodePc, instalarOpenCodePc, llaveOpenCodePc, noSePuedeInstalar } from '@/lib/opencode-pc';
import { ensureOpenCodeServer } from '@/lib/opencode-local';
import { openCodeStatus } from '@pyrohorns/llama/src/terminal';
import { useLocalAgents } from '@/store/local-agents';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';
import { validKey, type Slot } from '@/lib/cuentas-dobles';

const CUENTAS: { id: Slot; titulo: string }[] = [
  { id: 'app', titulo: 'Cuenta 1 (la de la app)' },
  { id: 'terminal', titulo: 'Cuenta 2' },
];

export default function OpenCodePc() {
  const pal = usePalette();
  const [info, setInfo] = useState(infoOpenCodePc);
  const [corriendo, setCorriendo] = useState(() => openCodeStatus().running);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [avance, setAvance] = useState<{ hecho: number; total: number } | null>(null);
  const [escribiendo, setEscribiendo] = useState<Slot | null>(null);
  const [texto, setTexto] = useState('');
  const [, refrescarLlaves] = useState(0);
  const modelos = useLocalAgents((x) => x.openCode.length);
  const cuenta = useSettings((s) => s.cuentaAgente.opencode) ?? 'app';
  const motivo = noSePuedeInstalar(info);

  const mirar = useCallback(() => {
    setInfo(infoOpenCodePc());
    setCorriendo(openCodeStatus().running);
  }, []);
  useEffect(() => {
    const t = setInterval(mirar, 3000);
    return () => clearInterval(t);
  }, [mirar]);

  const hacer = (nombre: string, trabajo: () => Promise<void>) => {
    if (ocupado) return;
    setOcupado(nombre);
    void trabajo()
      .catch((e: unknown) => Alert.alert('No se pudo', e instanceof Error ? e.message : 'Inténtalo otra vez.'))
      .finally(() => {
        setOcupado(null);
        setAvance(null);
        mirar();
      });
  };

  const instalar = () => hacer('instalar', () => instalarOpenCodePc((hecho, total) => setAvance({ hecho, total })));
  const encender = () =>
    hacer('encender', async () => {
      await ensureOpenCodeServer();
      const lista = await refreshOpenCodeModels();
      Alert.notice(`OpenCode encendido: ${lista.length} modelos disponibles`);
    });
  const apagar = () => {
    stopOpenCodeServer();
    mirar();
  };
  const guardar = (c: Slot) => {
    const llave = texto.trim();
    if (!validKey(llave)) return Alert.alert('Llave no válida', 'Pega la llave completa de opencode.ai, sin espacios.');
    guardarLlaveOpenCodePc(c, llave);
    olvidarLlavePago();
    setEscribiendo(null);
    setTexto('');
    refrescarLlaves((n) => n + 1);
    // Si el servidor corre con esa cuenta, la llave se conecta al momento (Go y Zen) y se piden los modelos de pago.
    if (corriendo && cuenta === c) hacer('llave', async () => void (await refreshOpenCodeModels()));
    else Alert.notice('Llave guardada. Se conecta al encender OpenCode con esa cuenta.');
  };
  const mb = (n: number) => `${Math.round(n / 1e6)} MB`;

  return (
    <Screen>
      <BackHeader title="🤖 OpenCode en este computador" subtitle={info?.installed ? (corriendo ? 'Encendido' : 'Instalado, apagado') : 'Sin instalar'} />
      <ScrollView contentContainerStyle={{ gap: 10, padding: 12, paddingBottom: 32 }}>
        <SectionLabel>Programa</SectionLabel>
        <Group>
          {!info?.installed ? (
            <Item
              first
              icon="down"
              title={ocupado === 'instalar' ? 'Instalando…' : 'Instalar OpenCode'}
              subtitle={motivo ?? (avance ? `${mb(avance.hecho)} de ${mb(avance.total)}` : `Se baja una vez (unos 130 MB, versión ${info?.version ?? ''}) y se comprueba su huella.`)}
              onPress={motivo ? undefined : instalar}
            />
          ) : corriendo ? (
            <Item first icon="stop" title="Apagar OpenCode" subtitle="El servidor corre solo en este equipo (127.0.0.1) con una contraseña que cambia cada vez." onPress={apagar} />
          ) : (
            <Item first icon="spark" title={ocupado === 'encender' ? 'Encendiendo…' : 'Encender OpenCode'} subtitle="Tarda unos segundos la primera vez." onPress={encender} />
          )}
          <Item icon="spark" title="Modelos disponibles" subtitle={modelos ? `${modelos} modelos (los gratis y los de tu plan)` : 'Enciende OpenCode para cargarlos'} />
        </Group>

        <SectionLabel>Llave de opencode.ai</SectionLabel>
        <Group>
          {CUENTAS.map((c, i) => {
            const tiene = !!llaveOpenCodePc(c.id);
            return (
              <Item
                key={c.id}
                first={i === 0}
                icon="spark"
                title={c.titulo}
                subtitle={tiene ? 'Llave guardada (cifrada). Usa tu plan OpenCode Go o Zen.' : 'Sin llave: solo los modelos gratis.'}
                onPress={() => setEscribiendo(escribiendo === c.id ? null : c.id)}
              >
                {escribiendo === c.id ? (
                  <View style={{ gap: 8, marginTop: 8 }}>
                    <TextInput value={texto} onChangeText={setTexto} autoCapitalize="none" autoCorrect={false} secureTextEntry placeholder="Pega aquí la llave" placeholderTextColor={pal.muted} accessibilityLabel={`Llave de OpenCode, ${c.titulo}`} style={{ color: pal.ink, borderWidth: 1, borderColor: pal.line, borderRadius: 12, padding: 10 }} />
                    <View style={{ flexDirection: 'row', gap: 12 }}>
                      <T size={13} weight="semibold" onPress={() => guardar(c.id)}>Guardar</T>
                      {tiene ? <T size={13} tone="muted" onPress={() => { borrarLlaveOpenCodePc(c.id); olvidarLlavePago(); setEscribiendo(null); refrescarLlaves((n) => n + 1); }}>Quitar la llave</T> : null}
                      <T size={13} tone="muted" onPress={() => { setEscribiendo(null); setTexto(''); }}>Cancelar</T>
                    </View>
                  </View>
                ) : null}
              </Item>
            );
          })}
        </Group>
        <T size={11} tone="muted">{`La cuenta que usa el Taller y el chat se elige al escoger el agente. Ahora: ${cuenta === 'app' ? 'Cuenta 1' : 'Cuenta 2'}.`}</T>

        <SectionLabel>Uso y presupuesto de Go</SectionLabel>
        <UsoOpenCodeGo />
        <Group>
          <Item first icon="spark" title="⚖️ Reparto de modelos" subtitle="Qué modelo usa cada actividad y el modo de ahorro según tu uso" onPress={() => router.push('/reparto-modelos')} />
        </Group>

        <SectionLabel>Proyectos</SectionLabel>
        <Group>
          <Item first icon="spark" title="Carpeta de los proyectos" subtitle={info?.projectsPath ?? ''} />
        </Group>
      </ScrollView>
    </Screen>
  );
}
