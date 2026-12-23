import { cancelAutomation, scheduleAutomation } from '@pyrohorns/llama/src/automations';
import { router } from 'expo-router';
import { Switch, useToast } from 'heroui-native';
import { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Group, Item } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { AUTOMATION_TOOLS, parseTime, timeLabel, type Automation, type AutomationTool } from '@/lib/automations';
import { runAutomation } from '@/lib/engine';
import { uid, useChat } from '@/store/chat';
import { usePalette } from '@/theme/use-palette';
import { fonts } from '@/theme/tokens';

/** Deja el aviso programado según la tarea. */
const arm = (a: Automation) => (a.enabled ? scheduleAutomation(a.id, a.name, a.hour, a.minute, a.weekdays) : cancelAutomation(a.id));

export default function Tareas() {
  const pal = usePalette();
  const { toast } = useToast();
  const tasks = useChat((s) => s.automations);
  const [name, setName] = useState('');
  const [prompt, setPrompt] = useState('');
  const [time, setTime] = useState('8:00');
  const [weekdays, setWeekdays] = useState(false);
  const [web, setWeb] = useState(false);
  const [tools, setTools] = useState<AutomationTool[]>([]);

  const input = { color: pal.text, fontFamily: fonts.ui, fontSize: 15, backgroundColor: pal.surface, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 };

  const create = () => {
    const at = parseTime(time);
    if (!prompt.trim() || !at) {
      toast.show({ variant: 'danger', label: !prompt.trim() ? 'Escribe qué debe hacer' : 'La hora no se entiende (por ejemplo 7:30)' });
      return;
    }
    const task: Automation = { id: uid(), name: name.trim() || prompt.trim().slice(0, 40), prompt: prompt.trim(), ...at, weekdays, web, tools, enabled: true, createdAt: Date.now() };
    useChat.getState().saveAutomation(task);
    arm(task);
    setName('');
    setPrompt('');
    toast.show({ label: `Programada: ${timeLabel(task)}` });
  };

  const run = async (id: string) => {
    router.navigate('/chat');
    const conv = await runAutomation(id);
    if (conv) useChat.getState().select(conv);
  };

  const toggle = (label: string, value: boolean, set: (v: boolean) => void) => (
    <Item key={label} icon="check" title={label} end={<Switch isSelected={value} onSelectedChange={set} />} />
  );

  return (
    <Screen keyboard>
      <BackHeader title="Tareas programadas" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }} keyboardShouldPersistTaps="handled">
        <T size={12} tone="muted">
          A la hora elegida llega un aviso; la tarea corre al tocarlo. Android puede retrasar el aviso unos minutos.
        </T>
        {tasks.length ? (
          <Group>
            {tasks.map((a, i) => (
              <Item
                key={a.id}
                first={i === 0}
                icon="tasks"
                title={a.name}
                subtitle={timeLabel(a)}
                onPress={() => void run(a.id)}
                end={
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Switch
                      isSelected={a.enabled}
                      onSelectedChange={(enabled) => {
                        useChat.getState().saveAutomation({ ...a, enabled });
                        arm({ ...a, enabled });
                      }}
                    />
                    <Pressable
                      onPress={() =>
                        Alert.alert('¿Borrar tarea?', `Se elimina «${a.name}».`, [
                          { text: 'Cancelar', style: 'cancel' },
                          { text: 'Borrar', style: 'destructive', onPress: () => { cancelAutomation(a.id); useChat.getState().removeAutomation(a.id); } },
                        ])
                      }
                      accessibilityRole="button"
                      accessibilityLabel={`Borrar ${a.name}`}
                      hitSlop={8}
                    >
                      <T size={13} tone="muted">
                        Borrar
                      </T>
                    </Pressable>
                  </View>
                }
              />
            ))}
          </Group>
        ) : null}
        <T weight="semibold">Nueva tarea</T>
        <TextInput value={name} onChangeText={setName} placeholder="Nombre (opcional)" placeholderTextColor={pal.muted} style={input} accessibilityLabel="Nombre de la tarea" />
        <TextInput value={prompt} onChangeText={setPrompt} multiline placeholder="Qué debe hacer (como si lo escribieras en el chat)" placeholderTextColor={pal.muted} style={{ ...input, minHeight: 80, textAlignVertical: 'top' }} accessibilityLabel="Qué debe hacer" />
        <TextInput value={time} onChangeText={setTime} placeholder="Hora, por ejemplo 8:00" placeholderTextColor={pal.muted} keyboardType="numbers-and-punctuation" style={input} accessibilityLabel="Hora" />
        <Group>
          {toggle('Solo de lunes a viernes', weekdays, setWeekdays)}
          {toggle('Buscar en internet', web, setWeb)}
          {AUTOMATION_TOOLS.map((t) => toggle(t.label, tools.includes(t.id), (on) => setTools((now) => (on ? [...now, t.id] : now.filter((x) => x !== t.id)))))}
        </Group>
        <Group>
          <Item first icon="plus" title="Programar la tarea" onPress={create} />
        </Group>
      </ScrollView>
    </Screen>
  );
}
