/**
 * «Lo que el asistente sabe de ti» (P55-A): un formulario con los datos típicos de un registro, una foto y notas libres.
 * Todo es opcional; se guarda cifrado en el teléfono, se edita y se borra cuando quieras.
 */
import { File, Paths } from 'expo-file-system';
import { Button, Input } from 'heroui-native';
import { useState } from 'react';
import { Image, View } from 'react-native';
import { PROFILE_FIELDS } from '@/data/profile';
import { errorSummary } from '@/lib/log';
import { useChat } from '@/store/chat';
import { Collapsible } from './list';
import { T } from './text';
import { Heading, Row } from './voice-settings';

const PHOTO = () => new File(Paths.document, 'perfil', 'foto.jpg');

function FieldInput({ field, value, onSave }: { field: (typeof PROFILE_FIELDS)[number]; value: string; onSave: (key: string, text: string) => void }) {
  const [text, setText] = useState(value);
  return (
    <Input
      value={text}
      onChangeText={setText}
      onEndEditing={() => text.trim() !== value && onSave(field.key, text)}
      placeholder={field.placeholder || field.label}
      keyboardType={field.keyboard === 'email-address' ? 'email-address' : field.keyboard === 'phone-pad' ? 'phone-pad' : field.keyboard === 'numeric' ? 'number-pad' : field.keyboard === 'url' ? 'url' : 'default'}
      autoCapitalize={field.keyboard === 'email-address' || field.keyboard === 'url' ? 'none' : 'sentences'}
      autoCorrect={false}
      accessibilityLabel={field.label}
    />
  );
}

export function ProfileSettings() {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [photoError, setPhotoError] = useState<string | null>(null);
  const profile = useChat((s) => s.profile);
  const { addProfile, removeProfile, setProfileField } = useChat.getState();
  const value = (key: string) => profile.find((p) => p.field === key)?.text ?? '';
  const filled = PROFILE_FIELDS.filter((f) => value(f.key)).length;
  const notes = profile.filter((p) => !p.field);
  const hasPhoto = !!profile.find((p) => p.field === 'foto');

  const pickPhoto = async () => {
    setPhotoError(null);
    try {
      const picked = await File.pickFileAsync({ mimeTypes: ['image/*'] });
      if (picked.canceled || !picked.result) return;
      const target = PHOTO();
      if (target.exists) target.delete();
      target.parentDirectory.create({ idempotent: true, intermediates: true });
      picked.result.copy(target);
      setProfileField('foto', 'foto.jpg');
    } catch (e) {
      setPhotoError(errorSummary(e));
    }
  };

  return (
    <Collapsible
      title="Lo que el asistente sabe de ti"
      detail={filled || hasPhoto || notes.length ? `${filled} datos${hasPhoto ? ' · con foto' : ''}${notes.length ? ` · ${notes.length} notas` : ''} · cifrado en este teléfono` : 'Vacío: tú decides qué poner'}
      open={open}
      onToggle={() => setOpen(!open)}
    >
      <View style={{ gap: 10 }}>
        <Heading>Foto de perfil (opcional)</Heading>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          {hasPhoto ? <Image source={{ uri: PHOTO().uri }} style={{ width: 64, height: 64, borderRadius: 32 }} accessibilityLabel="Tu foto" /> : null}
          <Button variant="ghost" onPress={() => void pickPhoto()}>
            <Button.Label>{hasPhoto ? 'Cambiar foto' : 'Elegir foto'}</Button.Label>
          </Button>
          {hasPhoto ? (
            <Button variant="ghost" onPress={() => { setProfileField('foto', ''); if (PHOTO().exists) PHOTO().delete(); }}>
              <Button.Label>Quitar</Button.Label>
            </Button>
          ) : null}
        </View>
        {photoError ? <T size={12}>{photoError}</T> : null}

        <Heading>Datos (todos opcionales)</Heading>
        {PROFILE_FIELDS.map((f) => (
          <View key={f.key} style={{ gap: 4 }}>
            <T size={12} tone="muted">
              {f.label}
            </T>
            <FieldInput field={f} value={value(f.key)} onSave={setProfileField} />
          </View>
        ))}

        <Heading>Notas libres</Heading>
        <Input value={note} onChangeText={setNote} placeholder="Algo más que quieras que sepa" maxLength={300} accessibilityLabel="Nota para el asistente" />
        <Button isDisabled={!note.trim()} onPress={() => { addProfile(note); setNote(''); }}>
          <Button.Label>Guardar nota</Button.Label>
        </Button>
        {notes.map((p) => (
          <Row key={p.id} title={p.text} detail="Mantén pulsado para borrarla" chosen={false} onPress={() => undefined} onLongPress={() => removeProfile(p.id)} />
        ))}
        <T size={11} tone="muted">
          Se guarda cifrado en este teléfono y no sale de él. El asistente lo lee en cada respuesta, y no guarda nada que no escribas tú. La
          foto se guarda en la carpeta de la app. Puedes borrar cualquier dato.
        </T>
      </View>
    </Collapsible>
  );
}
