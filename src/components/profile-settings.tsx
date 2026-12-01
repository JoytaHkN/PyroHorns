/** «Lo que el asistente sabe de ti» (P55-A): datos que escribes tú; cifrados en el teléfono, editables y borrables. */
import { Button, Input } from 'heroui-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useChat } from '@/store/chat';
import { Collapsible } from './list';
import { T } from './text';
import { Heading, Row } from './voice-settings';

export function ProfileSettings() {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const profile = useChat((s) => s.profile);
  const { addProfile, removeProfile } = useChat.getState();

  const add = () => {
    addProfile(draft);
    setDraft('');
  };

  return (
    <Collapsible
      title="Lo que el asistente sabe de ti"
      detail={profile.length ? `${profile.length} ${profile.length === 1 ? 'dato' : 'datos'} · cifrados en este teléfono` : 'Sin datos: tú decides qué escribir'}
      open={open}
      onToggle={() => setOpen(!open)}
    >
      <View style={{ gap: 6 }}>
        <Heading>Escribe lo que quieras que tenga en cuenta (tu nombre, tus horarios, cómo te gusta que te respondan)</Heading>
        <Input value={draft} onChangeText={setDraft} placeholder="Ej.: Me llamo Jonathan; prefiero respuestas cortas" maxLength={300} accessibilityLabel="Dato para el asistente" />
        <Button isDisabled={!draft.trim()} onPress={add}>
          <Button.Label>Guardar dato</Button.Label>
        </Button>
      </View>
      {profile.map((p) => (
        <Row key={p.id} title={p.text} detail="Mantén pulsado para borrarlo" chosen={false} onPress={() => undefined} onLongPress={() => removeProfile(p.id)} />
      ))}
      <T size={11} tone="muted">
        Se guarda cifrado en este teléfono y no sale de él. El asistente lo lee en cada respuesta. No guarda nada que no escribas tú. La
        ubicación no se guarda: solo se usa al preguntar dónde estás, y pide permiso la primera vez.
      </T>
    </Collapsible>
  );
}
