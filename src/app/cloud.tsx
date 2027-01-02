import { Button, Input, useToast } from 'heroui-native';
import { useCallback, useEffect, useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Collapsible } from '@/components/list';
import { Chip } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { CLOUD_COMPANIES } from '@/data/cloud-catalog';
import type { CloudProviderId } from '@/data/models';
import { cloudAvailable, deleteCloudKey, getCloudKey, saveCloudKey } from '@/lib/cloud';
import { modelsUrl, newOnes, parseLive } from '@/lib/cloud-models';
import { useLiveModels } from '@/store/live-models';
import { errorSummary } from '@/lib/log';
import { CLOUD_PROVIDERS } from '@/providers/cloud';

/** Clave de un proveedor, plegada hasta que se toca (P33): se guarda en el almacén seguro (S5-B) y nunca se vuelve a mostrar. */
function ProviderKey({ id, note, alCambiar }: { id: CloudProviderId; note: string; alCambiar: () => void }) {
  const [open, setOpen] = useState(false);
  const provider = CLOUD_PROVIDERS[id]!;
  const { toast } = useToast();
  const [saved, setSaved] = useState(false);
  const [key, setKey] = useState('');
  const live = useLiveModels((l) => l.byProvider[id]);
  const [loading, setLoading] = useState(false);
  /** Le pregunta al proveedor qué modelos tiene hoy y los suma al selector. */
  const updateModels = async () => {
    setLoading(true);
    try {
      const k = await getCloudKey(id);
      if (!k) throw new Error('Guarda primero tu clave.');
      const res = await fetch(modelsUrl(provider.chatUrl), { headers: { Authorization: `Bearer ${k}` } });
      if (res.status === 401 || res.status === 403) throw new Error('El proveedor rechazó la clave. Revisa que esté completa y vigente.');
      if (!res.ok) throw new Error(`El proveedor respondió ${res.status}.`);
      const models = parseLive(id, await res.json());
      if (!models.length) throw new Error('No devolvió modelos de chat.');
      useLiveModels.getState().set(id, models);
      toast.show({ variant: 'success', label: `${models.length} modelos`, description: `${newOnes(id, models).length} nuevos en el selector del chat.` });
    } catch (e) {
      toast.show({ variant: 'danger', label: 'No se pudo actualizar', description: errorSummary(e) });
    } finally {
      setLoading(false);
    }
  };
  const refresh = useCallback(() => {
    if (cloudAvailable) void getCloudKey(id).then((k) => { setSaved(!!k); alCambiar(); });
  }, [id, alCambiar]);
  useEffect(refresh, [refresh]);

  const run = async (op: () => Promise<void>, ok: string) => {
    try {
      await op();
      setKey('');
      toast.show({ variant: 'success', label: ok });
    } catch (e) {
      toast.show({ variant: 'danger', label: 'No se pudo guardar', description: errorSummary(e) });
    }
    refresh();
  };

  return (
    <Collapsible title={provider.name} detail={saved ? '● lista · clave guardada en este teléfono' : '○ sin clave · toca para pegarla'} open={open} onToggle={() => setOpen((v) => !v)}>
      <Input
        placeholder={saved ? 'Pega otra clave para cambiarla' : 'Pega aquí tu clave'}
        value={key}
        onChangeText={setKey}
        secureTextEntry
        autoComplete="password"
        importantForAutofill="yes"
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel={`Clave de ${provider.name}`}
      />
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Button isDisabled={!key.trim()} onPress={() => void run(() => saveCloudKey(id, key), 'Clave guardada')}>
          <Button.Label>Guardar</Button.Label>
        </Button>
        <Button variant="ghost" onPress={() => void Linking.openURL(provider.keyPage).catch(() => {})}>
          <Button.Label>Conseguir clave</Button.Label>
        </Button>
        {saved ? (
          <Button variant="ghost" isDisabled={loading} onPress={() => void updateModels()}>
            <Button.Label>{loading ? 'Consultando…' : 'Actualizar modelos'}</Button.Label>
          </Button>
        ) : null}
        {saved ? (
          <Button variant="ghost" onPress={() => Alert.alert('¿Quitar la clave?', `Se borra la clave de ${provider.name}.`, [{ text: 'Cancelar', style: 'cancel' }, { text: 'Quitar', style: 'destructive', onPress: () => void run(() => deleteCloudKey(id), 'Clave borrada') }])}>
            <Button.Label>Quitar</Button.Label>
          </Button>
        ) : null}
      </View>
      <T size={12} tone="muted">
        {note}{live ? ` · ${live.models.length} modelos al ${new Date(live.at).toLocaleDateString('es-CL')}` : ''}
      </T>
    </Collapsible>
  );
}

type Filtro = 'todos' | 'con' | 'sin';

export default function Cloud() {
  const lista = CLOUD_COMPANIES.filter((c) => !c.keyless);
  const [tienen, setTienen] = useState<Record<string, boolean>>({});
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [ayuda, setAyuda] = useState(false);
  /** Una sola lectura de las llaves para la tarjeta y los filtros (cada fila la vuelve a leer al guardar o quitar). */
  const alCambiar = useCallback(() => {
    if (!cloudAvailable) return;
    void Promise.all(lista.map(async (c) => [c.id, !!(await getCloudKey(c.id))] as const)).then((r) => setTienen(Object.fromEntries(r)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const listos = lista.filter((c) => tienen[c.id]);
  const visibles = lista.filter((c) => filtro === 'todos' || (filtro === 'con' ? tienen[c.id] : !tienen[c.id]));
  return (
    <Screen keyboard>
      <BackHeader title="Agente en la nube" subtitle="Tus mensajes salen del teléfono hacia el proveedor" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {/* P097: manda lo que ya está listo para usar. */}
        <Glass raised fire style={{ borderRadius: 26, padding: 16, gap: 10 }}>
          <T size={11} weight="bold" tone="muted" style={{ letterSpacing: 1.4 }}>{`LISTOS PARA USAR · ${listos.length}`}</T>
          {listos.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {listos.map((c) => <Chip key={c.id} label={`● ${CLOUD_PROVIDERS[c.id]?.name ?? c.id}`} onPress={() => setFiltro('con')} />)}
            </View>
          ) : null}
          <T size={12} tone="muted">{listos.length ? 'Los demás necesitan su clave: tócalos abajo.' : 'Ninguno todavía: toca un proveedor y pega su clave.'}</T>
        </Glass>
        <Collapsible title="ℹ Privacidad y modelos" open={ayuda} onToggle={() => setAyuda(!ayuda)}>
          <View style={{ padding: 12, gap: 6 }}>
            <T size={13} tone="muted">
              Con un modelo en la nube, tus mensajes y el historial de esa conversación salen del teléfono hacia el proveedor.
              Lee sus condiciones: algunos servicios gratuitos pueden guardar o usar lo que envías.
            </T>
            <T size={12} tone="muted">Los modelos se eligen en Agente, en el selector del cuadro de texto. Pollinations no necesita clave.</T>
          </View>
        </Collapsible>
        {cloudAvailable ? null : <T size={13}>Disponible solo en la app de Android.</T>}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
          <Chip label={`Todos ${lista.length}`} soft={filtro !== 'todos'} onPress={() => setFiltro('todos')} />
          <Chip label={`Con clave ${listos.length}`} soft={filtro !== 'con'} onPress={() => setFiltro('con')} />
          <Chip label={`Sin clave ${lista.length - listos.length}`} soft={filtro !== 'sin'} onPress={() => setFiltro('sin')} />
        </ScrollView>
        {visibles.map((c) => (
          <ProviderKey key={c.id} id={c.id} note={c.free} alCambiar={alCambiar} />
        ))}
      </ScrollView>
    </Screen>
  );
}
