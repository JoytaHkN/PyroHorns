import { Button, Input, useToast } from 'heroui-native';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { errorSummary } from '@/lib/log';
import { CONDITIONS, SAMPLE_PHRASES, sampleFile, sampleText, type Condition } from '@/lib/selftest/samples';
import { CONTACT_FILE, SAMPLES_DIR } from '@/lib/selftest/samples-dir';
import { fileSize, hasAllFilesAccess, keepScreenOn, readTextFile, recordSample, requestMicrophonePermission, stopListening, writeTextFile } from '@pyrohorns/llama';

/** Un WAV con solo la cabecera no tiene sonido. */
const recorded = (id: string, c: Condition) => fileSize(sampleFile(SAMPLES_DIR, id, c)) > 44;

/** P62: el usuario graba las frases de prueba tal como las oye la app; la Autoprueba las usa en vez de la voz sintética. */
export default function Record() {
  const { toast } = useToast();
  const [contact, setContact] = useState('');
  const [active, setActive] = useState<string | null>(null);
  const access = hasAllFilesAccess();

  useEffect(() => {
    void readTextFile(CONTACT_FILE)
      .then((t) => setContact(t.trim()))
      .catch(() => {});
    keepScreenOn(true);
    return () => {
      void stopListening();
      keepScreenOn(false);
    };
  }, []);

  const fail = (e: unknown) => toast.show({ variant: 'danger', label: 'No se pudo grabar', description: errorSummary(e) });

  const saveContact = (value: string) => {
    setContact(value);
    void writeTextFile(CONTACT_FILE, value.trim()).catch(fail);
  };

  const toggle = async (id: string, c: Condition) => {
    const key = `${id}${c}`;
    if (active === key) {
      void stopListening();
      return;
    }
    if (active) return;
    if (!(await requestMicrophonePermission())) return fail(new Error('Sin permiso de micrófono.'));
    setActive(key);
    try {
      await recordSample(sampleFile(SAMPLES_DIR, id, c));
    } catch (e) {
      fail(e);
    } finally {
      setActive(null);
    }
  };

  const count = SAMPLE_PHRASES.reduce((n, p) => n + CONDITIONS.filter((c) => recorded(p.id, c.key)).length, 0);

  return (
    <Screen>
      <BackHeader title="Grabar frases" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}>
        <T size={13} tone="muted">
          Toca para grabar, espera un segundo, di la frase, deja tres segundos y toca «Detener». Se guarda tal como lo oye el
          micrófono, en APK IA/pruebas/audio (solo en tu teléfono). Volver a grabar reemplaza la anterior.
        </T>
        {!access ? <T size={13}>Hace falta «Todo el almacenamiento» (Ajustes) para guardar las grabaciones.</T> : null}
        <T size={13} weight="semibold">
          Nombre de un contacto favorito, tal como está en el teléfono
        </T>
        <Input value={contact} onChangeText={saveContact} placeholder="Nombre del contacto" accessibilityLabel="Contacto de prueba" />
        <T size={12} tone="muted">
          {contact.trim()
            ? 'Guardado. Se usa en las frases 3 y 4.'
            : 'Sin este nombre, las frases 3 y 4 no se usan en la Autoprueba (queda la voz sintética).'}
        </T>
        <T size={13} weight="semibold">
          {count} de {SAMPLE_PHRASES.length * CONDITIONS.length} grabadas
        </T>
        {SAMPLE_PHRASES.map((p) => (
          <View key={p.id} style={{ gap: 6 }}>
            <T size={15} selectable>
              {p.id}. {sampleText(p, contact) || '(sin hablar)'}
            </T>
            {p.note ? (
              <T size={12} tone="muted">
                {p.note}
              </T>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {CONDITIONS.map((c) => {
                const key = `${p.id}${c.key}`;
                const on = active === key;
                return (
                  <Button key={c.key} size="sm" variant={on ? 'danger' : 'secondary'} isDisabled={!access || (!!active && !on)} onPress={() => void toggle(p.id, c.key)}>
                    <Button.Label>{on ? 'Detener' : `${recorded(p.id, c.key) ? '✓ ' : ''}${c.label}`}</Button.Label>
                  </Button>
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}
