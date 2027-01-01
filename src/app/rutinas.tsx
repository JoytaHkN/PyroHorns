import { Switch, useToast } from 'heroui-native';
import { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Collapsible, Group, Item } from '@/components/list';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { runRoutine } from '@/lib/engine';
import { parseStep, type Routine } from '@/lib/rutinas-propias';
import { uid } from '@/store/chat';
import { useRoutines } from '@/store/rutinas';
import { usePalette } from '@/theme/use-palette';
import { fonts } from '@/theme/tokens';

export default function Rutinas() {
  const pal = usePalette();
  const { toast } = useToast();
  const routines = useRoutines((s) => s.routines);
  const [name, setName] = useState('');
  const [steps, setSteps] = useState('');
  const [probando, setProbando] = useState<string | null>(null);
  const [nueva, setNueva] = useState(false);
  const [ayuda, setAyuda] = useState(false);
  const borrar = (r: Routine) => Alert.alert('¿Borrar rutina?', `Se elimina «${r.name}».`, [{ text: 'Cancelar', style: 'cancel' }, { text: 'Borrar', style: 'destructive', onPress: () => useRoutines.getState().remove(r.id) }]);
  const input = { color: pal.text, fontFamily: fonts.ui, fontSize: 15, backgroundColor: pal.surface, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 };

  const create = () => {
    const lines = steps.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!name.trim() || !lines.length) {
      toast.show({ variant: 'danger', label: !name.trim() ? 'Escribe la frase que la activa' : 'Escribe al menos una orden' });
      return;
    }
    const now = new Date();
    const bad = lines.map((l) => parseStep(l, now)).find((r) => !r.ok);
    if (bad && !bad.ok) {
      toast.show({ variant: 'danger', label: `«${bad.text}»`, description: bad.why });
      return;
    }
    useRoutines.getState().save({ id: uid(), name: name.trim(), steps: lines, enabled: true });
    setName('');
    setSteps('');
    setNueva(false);
    toast.show({ label: `Rutina «${name.trim()}» guardada` });
  };

  const probar = async (r: Routine) => {
    if (probando) return;
    setProbando(r.id);
    try {
      Alert.alert(`Rutina «${r.name}»`, (await runRoutine(r)).replace(/^Rutina «[^»]*»:\n/, ''));
    } finally {
      setProbando(null);
    }
  };
  const primera = routines.find((r) => r.enabled) ?? routines[0];
  const resto = routines.filter((r) => r !== primera);

  return (
    <Screen keyboard>
      <BackHeader title="Rutinas" subtitle="Una frase, varias órdenes seguidas" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }} keyboardShouldPersistTaps="handled">
        {/* P097: manda «tus rutinas»; el formulario y la explicación se abren aparte. */}
        {primera ? (
          <Glass raised fire style={{ borderRadius: 26, padding: 16, gap: 10 }}>
            <T size={11} weight="bold" tone="muted" style={{ letterSpacing: 1.4 }}>{`TUS RUTINAS · ${routines.length}`}</T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <T size={16} weight="bold" maxScale={1.3}>{`“${primera.name}”`}</T>
                <T size={11} tone="muted" maxScale={1.3}>{`${primera.steps.length} ${primera.steps.length === 1 ? 'orden' : 'órdenes'}`}</T>
              </View>
              <Pill small primary label={probando === primera.id ? 'Corriendo…' : '▶ Probar'} onPress={() => void probar(primera)} />
            </View>
            <T size={11} tone="muted" numberOfLines={2}>{primera.steps.join(' · ')}</T>
          </Glass>
        ) : (
          <Glass raised style={{ borderRadius: 24, padding: 16, gap: 6 }}>
            <T weight="bold">Tu primera rutina</T>
            <T size={12} tone="muted">Una frase que hace varias cosas seguidas, por ejemplo «buenos días».</T>
          </Glass>
        )}
        {resto.length ? (
          <Group>
            {resto.map((r, i) => (
              <Item
                key={r.id}
                first={i === 0}
                icon="spark"
                title={r.name}
                subtitle={r.steps.join(' · ')}
                end={
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Pressable onPress={() => void probar(r)} accessibilityRole="button" accessibilityLabel={`Probar ${r.name}`} hitSlop={8} style={{ minHeight: 44, justifyContent: 'center' }}>
                      <T size={13}>▶</T>
                    </Pressable>
                    <Switch isSelected={r.enabled} onSelectedChange={(enabled) => useRoutines.getState().save({ ...r, enabled })} />
                    <Pressable onPress={() => borrar(r)} accessibilityRole="button" accessibilityLabel={`Borrar ${r.name}`} hitSlop={8} style={{ minHeight: 44, justifyContent: 'center' }}>
                      <T size={13} tone="muted">Borrar</T>
                    </Pressable>
                  </View>
                }
              />
            ))}
          </Group>
        ) : null}
        {primera ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <T size={12} tone="muted" style={{ flex: 1 }}>{primera.enabled ? 'Activa: responde a su frase en el chat y con el orbe.' : 'Apagada: no responde a su frase.'}</T>
            <Switch isSelected={primera.enabled} onSelectedChange={(enabled) => useRoutines.getState().save({ ...primera, enabled })} />
            <Pressable onPress={() => borrar(primera)} accessibilityRole="button" accessibilityLabel={`Borrar ${primera.name}`} hitSlop={8} style={{ minHeight: 44, justifyContent: 'center' }}>
              <T size={13} tone="muted">Borrar</T>
            </Pressable>
          </View>
        ) : null}
        <Collapsible title="+ Nueva rutina" open={nueva} onToggle={() => setNueva(!nueva)}>
          <View style={{ padding: 12, gap: 10 }}>
            <TextInput value={name} onChangeText={setName} placeholder="Frase que la activa, por ejemplo: buenos días" placeholderTextColor={pal.muted} style={input} accessibilityLabel="Frase de la rutina" />
            <TextInput value={steps} onChangeText={setSteps} multiline placeholder={'Una orden por línea:\nlevanta el volumen\npon música de Shakira\nllévame al trabajo'} placeholderTextColor={pal.muted} style={{ ...input, minHeight: 110, textAlignVertical: 'top' }} accessibilityLabel="Órdenes de la rutina" />
            <Group>
              <Item first icon="plus" title="Guardar la rutina" onPress={create} />
            </Group>
          </View>
        </Collapsible>
        <Collapsible title="ℹ Cómo funcionan" open={ayuda} onToggle={() => setAyuda(!ayuda)}>
          <View style={{ padding: 12 }}>
            <T size={12} tone="muted">
              Una frase que hace varias cosas seguidas. Dila (o escríbela) en el chat o con el orbe y se ejecutan todas las órdenes. Para que corra a una hora, prográmala en «Tareas programadas» escribiendo la misma frase. Además de órdenes normales, una línea puede actuar dentro de otra app: toca «Redactar», escribe «hola», atrás, espera 2 (necesita encender «PyroHorns · alarmas» en Accesibilidad; enviar, pagar, borrar o publicar siempre piden tu confirmación). Por lugar todavía no: Android pide un permiso de ubicación permanente que no se ha elegido.
            </T>
          </View>
        </Collapsible>
      </ScrollView>
    </Screen>
  );
}
