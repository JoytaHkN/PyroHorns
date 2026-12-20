import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { Chips } from '@/components/chips';
import { Group, Item, SectionLabel } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import type { Address, ReplyDetail, ReplyLanguage, ReplyStyle } from '@/lib/profile-prefs';
import { useSettings } from '@/store/settings';

const LANGUAGES: { id: ReplyLanguage; label: string }[] = [
  { id: 'auto', label: 'El mío' },
  { id: 'es', label: 'Español' },
  { id: 'en', label: 'Inglés' },
  { id: 'pt', label: 'Portugués' },
  { id: 'fr', label: 'Francés' },
  { id: 'de', label: 'Alemán' },
  { id: 'it', label: 'Italiano' },
];
const STYLES: { id: ReplyStyle; label: string }[] = [
  { id: 'auto', label: 'Como siempre' },
  { id: 'cercano', label: 'Cercano' },
  { id: 'formal', label: 'Formal' },
];
const DETAILS: { id: ReplyDetail; label: string }[] = [
  { id: 'auto', label: 'Como siempre' },
  { id: 'breve', label: 'Breve' },
  { id: 'normal', label: 'Normal' },
  { id: 'detallado', label: 'Detallado' },
];
const ADDRESS: { id: Address; label: string }[] = [
  { id: 'auto', label: 'Como siempre' },
  { id: 'apodo', label: 'Por mi apodo' },
  { id: 'nombre', label: 'Por mi nombre' },
  { id: 'ninguno', label: 'Sin nombre' },
];

/** «Preferencias»: cómo quiero que responda y se comporte el asistente. Cada opción entra en la instrucción del modelo. */
export default function PerfilPreferenciasScreen() {
  const prefs = useSettings((s) => s.prefs);
  const setPrefs = useSettings((s) => s.setPrefs);
  return (
    <Screen>
      <BackHeader title="Preferencias" subtitle="Cómo quieres que responda el asistente" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}>
        <SectionLabel>Respuestas</SectionLabel>
        <Group>
          <Item first icon="globe" title="Idioma de respuesta" subtitle="«El mío»: contesta en el idioma en que le escribes.">
            <View style={{ marginTop: 10 }}>
              <Chips values={LANGUAGES} value={prefs.language} onPick={(language) => setPrefs({ language })} />
            </View>
          </Item>
          <Item icon="chat" title="Estilo" subtitle="Tono con el que te habla.">
            <View style={{ marginTop: 10 }}>
              <Chips values={STYLES} value={prefs.style} onPick={(style) => setPrefs({ style })} />
            </View>
          </Item>
          <Item icon="note" title="Nivel de detalle" subtitle="Cuánto se extiende al responder.">
            <View style={{ marginTop: 10 }}>
              <Chips values={DETAILS} value={prefs.detail} onPick={(detail) => setPrefs({ detail })} />
            </View>
          </Item>
          <Item icon="spark" title="Cómo llamarme" subtitle="Usa un dato de Mi identidad que el asistente pueda ver.">
            <View style={{ marginTop: 10 }}>
              <Chips values={ADDRESS} value={prefs.address} onPick={(address) => setPrefs({ address })} />
            </View>
          </Item>
        </Group>
        <T size={11} tone="muted">
          Lo que eliges se añade a las instrucciones del asistente. «Como siempre» no cambia nada. Un modelo pequeño del teléfono puede seguir peor una instrucción que uno de la nube.
        </T>

        <SectionLabel>Comportamiento</SectionLabel>
        <Group>
          <Item first icon="sliders" title="Modos y habilidades" subtitle="Instrucciones de cada modo y archivos SKILL.md" onPress={() => router.push('/modos')} />
          <Item icon="chat" title="Responder en voz alta" subtitle="Se cambia en Ajustes → Voz y asistente" onPress={() => router.push({ pathname: '/settings', params: { section: 'voz' } })} />
        </Group>
      </ScrollView>
    </Screen>
  );
}
