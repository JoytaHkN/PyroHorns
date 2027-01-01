import { useUndo } from '@/components/use-undo';
import { pickDocuments } from '@/lib/pick';
/**
 * Formularios de «Mi perfil» (P55-A): los datos de un registro, la foto y las notas libres. Todo es opcional; se guarda cifrado en el
 * teléfono, se edita y se borra cuando quieras. «Mi identidad» y «Lo que el asistente sabe de mí» usan estos mismos campos, pero cada uno
 * muestra solo los suyos (`scope` en `data/profile.ts`).
 */
import { File, Paths } from 'expo-file-system';
import { Button, Input } from 'heroui-native';
import { useState } from 'react';
import { Image, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { dialOf } from '@/data/countries';
import { fieldsOf, type ProfileFieldDef } from '@/data/profile';
import { errorSummary } from '@/lib/log';
import { MONTHS, daysIn, emailSuggestions, formatBirth, isEmail, formatPhone, inList, normalizeWeb, parseBirth, parseList, toggleInList, type DateParts } from '@/lib/profile-format';
import { useChat } from '@/store/chat';
import { Select } from './select';
import { T } from './text';
import { Heading, Row } from './voice-settings';

export const PHOTO = () => new File(Paths.document, 'perfil', 'foto.jpg');
/** Borra el archivo de la foto (los datos de la tabla los quita quien llama). */
export const deletePhotoFile = () => {
  try {
    if (PHOTO().exists) PHOTO().delete();
  } catch {
    // Sin archivo o sin permiso: no hay nada más que quitar.
  }
};

interface FieldProps {
  field: ProfileFieldDef;
  value: string;
  onSave: (key: string, text: string) => void;
}

/** Fecha con tres listas: día, mes y año. Se guarda cuando están las tres. */
function BirthInput({ field, value, onSave }: FieldProps) {
  const [parts, setParts] = useState<DateParts>(() => parseBirth(value));
  const now = new Date().getFullYear();
  const set = (next: DateParts) => {
    const date = formatBirth(next);
    setParts(date ? parseBirth(date) : next);
    if (date) onSave(field.key, date);
  };
  const clear = () => {
    setParts({});
    onSave(field.key, '');
  };
  const days = Array.from({ length: daysIn(parts.month, parts.year) }, (_, i) => String(i + 1));
  const years = Array.from({ length: 110 }, (_, i) => String(now - i));
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <Select flex={1} label="Día" placeholder="Día" value={parts.day ? String(parts.day) : ''} options={days} selected={(o) => Number(o) === parts.day} onPick={(o) => set({ ...parts, day: Number(o) })} onClear={clear} />
        <Select flex={1.6} label="Mes" placeholder="Mes" value={parts.month ? MONTHS[parts.month - 1]! : ''} options={MONTHS} selected={(o) => MONTHS.indexOf(o) + 1 === parts.month} onPick={(o) => set({ ...parts, month: MONTHS.indexOf(o) + 1 })} onClear={clear} />
        <Select flex={1.2} label="Año" placeholder="Año" value={parts.year ? String(parts.year) : ''} options={years} selected={(o) => Number(o) === parts.year} onPick={(o) => set({ ...parts, year: Number(o) })} onClear={clear} />
      </View>
      {value && !parseBirth(value).year ? <T size={11} tone="muted">{`Guardado antes: ${value}. Elige de nuevo para cambiarlo.`}</T> : null}
    </View>
  );
}

function Suggestion({ text, onPress }: { text: string; onPress: () => void }) {
  return (
    <Button variant="ghost" size="sm" hitSlop={8} onPress={onPress}>
      <Button.Label>{text}</Button.Label>
    </Button>
  );
}

function TextField({ field, value, onSave, dial }: FieldProps & { dial?: string }) {
  const [text, setText] = useState(value);
  const phone = field.keyboard === 'phone-pad';
  const email = field.keyboard === 'email-address';
  const web = field.keyboard === 'url';
  const save = (raw: string) => {
    const next = phone ? formatPhone(raw) : web ? normalizeWeb(raw) : raw.trim();
    setText(next);
    if (next !== value) onSave(field.key, next);
  };
  return (
    <View style={{ gap: 4 }}>
      <Input
        value={text}
        onChangeText={setText}
        onEndEditing={() => save(text)}
        placeholder={phone && dial ? `+${dial} …` : field.placeholder || field.label}
        keyboardType={email ? 'email-address' : phone ? 'phone-pad' : field.keyboard === 'numeric' ? 'number-pad' : web ? 'url' : 'default'}
        autoCapitalize={email || web ? 'none' : 'words'}
        autoCorrect={false}
        autoComplete={email ? 'email' : phone ? 'tel' : field.key === 'codigo_postal' ? 'postal-code' : undefined}
        accessibilityLabel={field.label}
      />
      {email && text.trim() && !isEmail(text) && !emailSuggestions(text).length ? <T size={11} tone="error">Revisa el correo: debe verse como nombre@dominio.com, sin espacios.</T> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {phone && dial && !text.trim().startsWith('+') ? <Suggestion text={`Añadir +${dial}`} onPress={() => save(`+${dial} ${text}`)} /> : null}
        {email ? emailSuggestions(text).slice(0, 3).map((s) => <Suggestion key={s} text={s} onPress={() => save(s)} />) : null}
      </View>
    </View>
  );
}

function Field({ field, value, onSave, dial }: FieldProps & { dial?: string }) {
  if (field.kind === 'date') return <BirthInput field={field} value={value} onSave={onSave} />;
  if (field.kind === 'choice' || field.kind === 'multi') {
    const multiple = field.kind === 'multi';
    return (
      <Select
        label={field.label}
        placeholder={field.placeholder}
        value={value}
        options={field.options ?? []}
        extra={multiple ? parseList(value) : value ? [value] : []}
        multiple={multiple}
        custom
        selected={(o) => (multiple ? inList(value, o) : o === value)}
        onPick={(o) => onSave(field.key, multiple ? toggleInList(value, o) : o)}
        onClear={() => onSave(field.key, '')}
      />
    );
  }
  return <TextField field={field} value={value} onSave={onSave} dial={dial} />;
}

const useValue = () => {
  const profile = useChat((s) => s.profile);
  return { profile, value: (key: string) => profile.find((p) => p.field === key)?.text ?? '' };
};

/** «Mi identidad»: quién soy. La foto y los datos que me identifican. */
export function IdentityForm() {
  const [photoError, setPhotoError] = useState<string | null>(null);
  const { profile, value } = useValue();
  const { setProfileField } = useChat.getState();
  const hasPhoto = !!profile.find((p) => p.field === 'foto');

  const pickPhoto = async () => {
    setPhotoError(null);
    try {
      const [picked] = await pickDocuments({ types: ['image/*'] });
      if (!picked) return;
      const target = PHOTO();
      if (target.exists) target.delete();
      target.parentDirectory.create({ idempotent: true, intermediates: true });
      await new File(picked.uri).copy(target);
      setProfileField('foto', 'foto.jpg');
    } catch (e) {
      setPhotoError(errorSummary(e));
    }
  };

  return (
    <View style={{ gap: 10 }}>
      <Heading>Foto de perfil (opcional)</Heading>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {hasPhoto ? <Image source={{ uri: PHOTO().uri }} style={{ width: 64, height: 64, borderRadius: 32 }} accessibilityLabel="Tu foto" /> : null}
        <Button variant="ghost" onPress={() => void pickPhoto()}>
          <Button.Label>{hasPhoto ? 'Cambiar foto' : 'Elegir foto'}</Button.Label>
        </Button>
        {hasPhoto ? (
          <Button variant="ghost" onPress={() => Alert.alert('¿Quitar la foto?', 'Se borra tu foto de perfil.', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Quitar', style: 'destructive', onPress: () => { setProfileField('foto', ''); if (PHOTO().exists) PHOTO().delete(); } }])}>
            <Button.Label>Quitar</Button.Label>
          </Button>
        ) : null}
      </View>
      {photoError ? <T size={12}>{photoError}</T> : null}

      <Heading>Datos (todos opcionales)</Heading>
      {fieldsOf('identidad').map((f) => (
        <View key={f.key} style={{ gap: 4 }}>
          <T size={12} tone="muted">
            {f.label}
          </T>
          <Field field={f} value={value(f.key)} onSave={setProfileField} dial={dialOf(value('pais'))} />
        </View>
      ))}
    </View>
  );
}

/** «Lo que el asistente sabe de mí»: el contexto que el asistente usa para personalizar (datos de contexto y notas). */
export function ContextForm() {
  const [note, setNote] = useState('');
  const { profile, value } = useValue();
  const undo = useUndo();
  const { addProfile, removeProfile, setProfileField, setProfileShare } = useChat.getState();
  const notes = profile.filter((p) => !p.field);

  return (
    <View style={{ gap: 10 }}>
      <Heading>Datos de contexto (todos opcionales)</Heading>
      {fieldsOf('contexto').map((f) => (
        <View key={f.key} style={{ gap: 4 }}>
          <T size={12} tone="muted">
            {f.label}
          </T>
          <Field field={f} value={value(f.key)} onSave={setProfileField} />
        </View>
      ))}

      <Heading>Notas libres</Heading>
      <Input value={note} onChangeText={setNote} placeholder="Algo más que quieras que sepa" maxLength={300} accessibilityLabel="Nota para el asistente" />
      <Button isDisabled={!note.trim()} onPress={() => { addProfile(note); setNote(''); }}>
        <Button.Label>Guardar nota</Button.Label>
      </Button>
      {notes.map((p) => (
        <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Row title={p.text} detail={p.share === false ? 'El asistente no la usa · mantén pulsado para borrarla' : 'Mantén pulsado para borrarla'} chosen={false} onPress={() => undefined} onLongPress={() => undo('Dato borrado', removeProfile(p.id))} />
          </View>
          <Button variant="ghost" size="sm" hitSlop={8} onPress={() => setProfileShare(p.id, p.share === false)} accessibilityLabel={p.share === false ? 'Dejar que el asistente use esta nota' : 'Que el asistente no use esta nota'}>
            <Button.Label>{p.share === false ? 'No se usa' : 'Se usa'}</Button.Label>
          </Button>
        </View>
      ))}
    </View>
  );
}
