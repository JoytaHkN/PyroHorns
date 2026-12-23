import { Switch, useToast } from 'heroui-native';
import { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Group, Item } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { parseStep } from '@/lib/rutinas-propias';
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
    toast.show({ label: `Rutina «${name.trim()}» guardada` });
  };

  return (
    <Screen keyboard>
      <BackHeader title="Rutinas" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }} keyboardShouldPersistTaps="handled">
        <T size={12} tone="muted">
          Una frase que hace varias cosas seguidas. Dila (o escríbela) en el chat o con el orbe y se ejecutan todas las órdenes. Para que corra a una hora, prográmala en «Tareas programadas» escribiendo la misma frase. Además de órdenes normales, una línea puede actuar dentro de otra app: toca «Redactar», escribe «hola», atrás, espera 2 (necesita encender «PyroHorns · alarmas» en Accesibilidad; enviar, pagar, borrar o publicar siempre piden tu confirmación). Por lugar todavía no: Android pide un permiso de ubicación permanente que no se ha elegido.
        </T>
        {routines.length ? (
          <Group>
            {routines.map((r, i) => (
              <Item
                key={r.id}
                first={i === 0}
                icon="spark"
                title={r.name}
                subtitle={r.steps.join(' · ')}
                end={
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Switch isSelected={r.enabled} onSelectedChange={(enabled) => useRoutines.getState().save({ ...r, enabled })} />
                    <Pressable onPress={() => Alert.alert('¿Borrar rutina?', `Se elimina «${r.name}».`, [{ text: 'Cancelar', style: 'cancel' }, { text: 'Borrar', style: 'destructive', onPress: () => useRoutines.getState().remove(r.id) }])} accessibilityRole="button" accessibilityLabel={`Borrar ${r.name}`} hitSlop={8}>
                      <T size={13} tone="muted">Borrar</T>
                    </Pressable>
                  </View>
                }
              />
            ))}
          </Group>
        ) : null}
        <T weight="semibold">Nueva rutina</T>
        <TextInput value={name} onChangeText={setName} placeholder="Frase que la activa, por ejemplo: buenos días" placeholderTextColor={pal.muted} style={input} accessibilityLabel="Frase de la rutina" />
        <TextInput value={steps} onChangeText={setSteps} multiline placeholder={'Una orden por línea:\nlevanta el volumen\npon música de Shakira\nllévame al trabajo'} placeholderTextColor={pal.muted} style={{ ...input, minHeight: 110, textAlignVertical: 'top' }} accessibilityLabel="Órdenes de la rutina" />
        <Group>
          <Item first icon="plus" title="Guardar la rutina" onPress={create} />
        </Group>
      </ScrollView>
    </Screen>
  );
}
