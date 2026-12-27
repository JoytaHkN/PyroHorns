import { Directory, Paths } from 'expo-file-system';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import { hasAllFilesAccess, shareFile } from '@pyrohorns/llama';
import { localSendAnnounce, localSendAnswer, localSendCancel, localSendScan, localSendSend, localSendStart, localSendStop, onLocalSend, type LocalSendEvent } from '@pyrohorns/llama/src/localsend';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Group, Item, ProgressBar, SectionLabel } from '@/components/list';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { fractionOf, requestText, sizeText, upsertPeer, type Peer } from '@/lib/compartir-cerca';
import { errorSummary } from '@/lib/log';
import { pickDocuments, type PickedDoc } from '@/lib/pick';
import { Spinner } from '@/components/spinner';
import { keepWorking } from '@/lib/background';

interface Received {
  name: string;
  path: string;
  size: number;
  from: string;
}
interface Moving {
  text: string;
  fraction: number | null;
}

const plain = (uri: string) => decodeURI(uri.replace(/^file:\/\//, ''));
/** Con acceso a todos los archivos, en Documentos/PyroHorns/Recibidos; si no, en la carpeta privada de la app. */
const receiveDir = () => (hasAllFilesAccess() ? '/storage/emulated/0/Documents/PyroHorns/Recibidos' : plain(new Directory(Paths.document, 'recibidos').uri));

/**
 * Compartir con dispositivos cercanos (como Huawei Share, con el protocolo abierto LocalSend): solo funciona mientras esta pantalla
 * está abierta. Hace falta que los dos estén en la misma wifi. Quien recibe siempre confirma antes de aceptar.
 */
export default function CompartirCerca() {
  const [peers, setPeers] = useState<Peer[]>([]);
  const [received, setReceived] = useState<Received[]>([]);
  const [chosen, setChosen] = useState<PickedDoc[]>([]);
  const [incoming, setIncoming] = useState<Moving | null>(null);
  const [outgoing, setOutgoing] = useState<Moving | null>(null);
  const [scanning, setScanning] = useState(false);
  const [ready, setReady] = useState<{ alias: string; ip: string } | null>(null);
  const [error, setError] = useState('');
  const sending = useRef(false);

  const handle = useCallback((e: LocalSendEvent) => {
    switch (e.type) {
      case 'device':
        setPeers((list) => upsertPeer(list, { alias: e.alias, ip: e.ip, port: e.port, protocol: e.protocol, model: e.model, kind: e.kind }));
        break;
      case 'request':
        Alert.alert(
          'Archivos entrantes',
          requestText(e.alias, e.files),
          [
            { text: 'Rechazar', style: 'cancel', onPress: () => localSendAnswer(e.sessionId, false) },
            { text: 'Aceptar', onPress: () => localSendAnswer(e.sessionId, true) },
          ],
          { cancelable: false },
        );
        break;
      case 'progress':
        setIncoming({ text: `Recibiendo ${e.name}`, fraction: fractionOf(e.done, e.size) });
        break;
      case 'received':
        setReceived((list) => [{ name: e.name, path: e.path, size: e.size, from: e.alias }, ...list]);
        break;
      case 'done':
        setIncoming(null);
        break;
      case 'cancelled':
        setIncoming(null);
        Alert.alert('Envío cancelado', `${e.alias} canceló el envío.`);
        break;
      case 'sendProgress':
        setOutgoing({ text: `Enviando ${e.name}${e.count > 1 ? ` (${e.index} de ${e.count})` : ''}`, fraction: fractionOf(e.done, e.size) });
        break;
      case 'sendDone':
        sending.current = false;
        setOutgoing(null);
        setChosen([]);
        Alert.alert('Enviado', e.count === 1 ? 'Se envió 1 archivo.' : `Se enviaron ${e.count} archivos.`);
        break;
      case 'sendError':
        sending.current = false;
        setOutgoing(null);
        Alert.alert('No se pudo enviar', e.message);
        break;
      case 'scanDone':
        setScanning(false);
        break;
    }
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = onLocalSend(handle);
    // P108: mientras esta pantalla recibe, la app sigue con el teléfono bloqueado y no se cierra sola.
    let release: (() => void) | null = null;
    try {
      const info = localSendStart(`PyroHorns ${Platform.constants?.Model ?? ''}`.trim(), receiveDir());
      release = keepWorking('LocalSend recibiendo', '', { notify: false });
      setReady({ alias: info.alias, ip: info.ip });
      if (!info.ip) setError('No encuentro la red wifi: conéctate a la misma que el otro dispositivo.');
    } catch (e) {
      setError(e instanceof Error ? e.message : errorSummary(e));
    }
    return () => {
      sub.remove();
      localSendStop();
      release?.();
    };
  }, [handle]);

  const refresh = () => {
    localSendAnnounce();
    setScanning(true);
    localSendScan();
  };
  useEffect(() => {
    if (ready) refresh();
  }, [ready]);

  const pick = async () => {
    try {
      const files = await pickDocuments({ multiple: true, copy: false });
      if (files.length) setChosen(files);
    } catch (e) {
      Alert.alert('No se pudo elegir', e instanceof Error ? e.message : errorSummary(e));
    }
  };

  const sendTo = (peer: Peer) => {
    if (sending.current) return;
    if (!chosen.length) return void Alert.alert('Elige qué enviar', 'Toca «Elegir archivos» y luego el dispositivo.');
    sending.current = true;
    setOutgoing({ text: `Esperando que ${peer.alias} acepte…`, fraction: null });
    localSendSend(
      { ip: peer.ip, port: peer.port, protocol: peer.protocol },
      chosen.map((f, i) => ({ id: `f${i}`, uri: f.uri, name: f.name, size: f.size, type: f.mime ?? 'application/octet-stream' })),
    );
  };

  const bar = (m: Moving) => (
    <>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Spinner />
        <T size={13} style={{ flex: 1 }} numberOfLines={2}>{m.text}</T>
      </View>
      {m.fraction !== null ? <ProgressBar value={m.fraction} /> : null}
    </>
  );

  return (
    <Screen>
      <BackHeader title="Compartir cerca" subtitle="Envía y recibe con otros dispositivos de tu wifi (LocalSend)" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }}>
        <Glass style={{ borderRadius: 18, padding: 12, gap: 4 }}>
          <T size={13} weight="semibold">{ready ? `Visible como «${ready.alias}»` : 'Preparando…'}</T>
          <T size={12} tone="muted">
            Solo estás visible mientras esta pantalla está abierta. Los dos dispositivos deben estar en la misma wifi y con LocalSend (Android, iPhone, Windows, Mac o Linux) o PyroHorns. Quien recibe siempre confirma.
          </T>
          {error ? <T size={12} tone="error">{error}</T> : null}
        </Glass>

        {incoming ? <Glass style={{ borderRadius: 18, padding: 12, gap: 4 }}>{bar(incoming)}</Glass> : null}
        {outgoing ? (
          <Glass style={{ borderRadius: 18, padding: 12, gap: 6 }}>
            {bar(outgoing)}
            <Pill small label="Cancelar" onPress={() => localSendCancel()} />
          </Glass>
        ) : null}

        <SectionLabel>Qué enviar</SectionLabel>
        <Group>
          <Item
            first
            icon="plus"
            title={chosen.length ? `${chosen.length} ${chosen.length === 1 ? 'archivo elegido' : 'archivos elegidos'}` : 'Elegir archivos'}
            subtitle={chosen.length ? chosen.slice(0, 3).map((f) => f.name).join(', ') + (chosen.length > 3 ? '…' : '') : 'Cualquier tipo; luego toca el dispositivo de destino'}
            onPress={() => void pick()}
          />
        </Group>

        <SectionLabel>Dispositivos cerca</SectionLabel>
        {peers.length ? (
          <Group>
            {peers.map((p, i) => (
              <Item key={p.ip} first={i === 0} icon="chip" title={p.alias} subtitle={`${p.model || p.kind || 'Dispositivo'} · ${p.ip}${chosen.length ? ' · toca para enviar' : ''}`} onPress={() => sendTo(p)} />
            ))}
          </Group>
        ) : (
          <T size={13} tone="muted">{scanning ? 'Buscando…' : 'No encontré ninguno. Abre LocalSend en el otro dispositivo y toca «Buscar de nuevo».'}</T>
        )}
        <Pill small label={scanning ? 'Buscando…' : 'Buscar de nuevo'} onPress={refresh} />

        {received.length ? (
          <>
            <SectionLabel>Recibidos</SectionLabel>
            <Group>
              {received.map((r, i) => (
                <Item
                  key={r.path}
                  first={i === 0}
                  icon="note"
                  title={r.name}
                  subtitle={`${sizeText(r.size)} · de ${r.from} · toca para compartir`}
                  onPress={() => void shareFile(r.path, 'application/octet-stream').catch((e: unknown) => Alert.alert('No se pudo compartir', e instanceof Error ? e.message : errorSummary(e)))}
                />
              ))}
            </Group>
            <T size={11} tone="muted">{`Guardados en ${receiveDir()}`}</T>
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
