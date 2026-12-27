import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { SectionLabel } from '@/components/list';
import { T } from '@/components/text';
import { buildRequest, mailtoUrl, REGIONS, searchPrompt, validEmail, type Region } from '@/lib/borrar-datos';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';

/** Pedir que borren tus datos: la app redacta, tú envías. Nada se manda solo ni se maneja un navegador por ti. */
export default function BorrarDatos() {
  const pal = usePalette();
  const [region, setRegion] = useState<Region>('general');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [place, setPlace] = useState('');
  const [company, setCompany] = useState('');
  const [to, setTo] = useState('');
  const [details, setDetails] = useState('');
  const input = { color: pal.text, fontFamily: fonts.ui, fontSize: 15, backgroundColor: pal.surface, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 };

  const draft = name.trim() && validEmail(email) ? buildRequest({ region, name, email, company, details }) : null;

  return (
    <Screen keyboard>
      <BackHeader title="Borrar mis datos en internet" subtitle="Pide a empresas y sitios que borren lo que tienen de ti; tú decides qué se envía y a quién" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Glass style={{ borderRadius: 18, padding: 12, gap: 4 }}>
          <T size={13} weight="semibold">Cómo funciona</T>
          <T size={12} tone="muted">
            1) Pide al chat que busque dónde aparecen tus datos. 2) Por cada empresa, redacta aquí la solicitud. 3) Se abre tu correo con el texto puesto y tú lo envías.
            La plantilla es orientativa, no asesoría legal. La búsqueda sale a internet con tu nombre.
          </T>
        </Glass>

        <SectionLabel>1 · Buscar dónde apareces</SectionLabel>
        <TextInput value={name} onChangeText={setName} placeholder="Tu nombre completo" placeholderTextColor={pal.muted} style={input} accessibilityLabel="Tu nombre completo" />
        <TextInput value={place} onChangeText={setPlace} placeholder="Ciudad o país (opcional)" placeholderTextColor={pal.muted} style={input} accessibilityLabel="Ciudad o país" />
        <Pill
          small
          label="Copiar la pregunta e ir al chat"
          onPress={() => {
            if (!name.trim()) return Alert.alert('Falta tu nombre', 'Escríbelo arriba.');
            void Clipboard.setStringAsync(searchPrompt(name, place)).then(() => {
              Alert.alert('Copiada', 'Pégala en el chat. Responde con enlaces para pedir la eliminación.');
              router.navigate('/chat');
            });
          }}
        />

        <SectionLabel>2 · Redactar la solicitud</SectionLabel>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {REGIONS.map((r) => (
            <Pressable key={r.key} onPress={() => setRegion(r.key)} accessibilityRole="button" accessibilityState={{ selected: region === r.key }}>
              <T size={12} weight={region === r.key ? 'semibold' : 'regular'} tone={region === r.key ? undefined : 'muted'}>{`${region === r.key ? '● ' : '○ '}${r.label}`}</T>
            </Pressable>
          ))}
        </View>
        <TextInput value={email} onChangeText={setEmail} placeholder="Tu correo (para que te identifiquen)" placeholderTextColor={pal.muted} style={input} keyboardType="email-address" autoCapitalize="none" accessibilityLabel="Tu correo" />
        <TextInput value={company} onChangeText={setCompany} placeholder="Empresa o sitio" placeholderTextColor={pal.muted} style={input} accessibilityLabel="Empresa o sitio" />
        <TextInput value={to} onChangeText={setTo} placeholder="Correo de privacidad de esa empresa" placeholderTextColor={pal.muted} style={input} keyboardType="email-address" autoCapitalize="none" accessibilityLabel="Correo de la empresa" />
        <TextInput value={details} onChangeText={setDetails} multiline placeholder="Dónde aparecen tus datos (enlace o descripción, opcional)" placeholderTextColor={pal.muted} style={{ ...input, minHeight: 70, textAlignVertical: 'top' }} accessibilityLabel="Dónde aparecen tus datos" />

        {draft ? (
          <Glass style={{ borderRadius: 18, padding: 12, gap: 6 }}>
            <T size={12} weight="semibold">{draft.subject}</T>
            <T size={12} tone="muted" selectable>{draft.body}</T>
            <Pill small label="Copiar texto" onPress={() => void Clipboard.setStringAsync(`${draft.subject}\n\n${draft.body}`)} />
            <Pill
              small
              primary
              label="Abrir en mi correo (tú lo envías)"
              onPress={() => {
                if (!validEmail(to)) return Alert.alert('Falta el correo de la empresa', 'Búscalo en su política de privacidad o pídeselo al chat.');
                void Linking.openURL(mailtoUrl(to, draft));
              }}
            />
          </Glass>
        ) : (
          <T size={12} tone="muted">Escribe tu nombre y un correo válido para ver el texto.</T>
        )}
      </ScrollView>
    </Screen>
  );
}
