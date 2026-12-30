import { Switch } from 'heroui-native';
import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { Chips } from '@/components/chips';
import { Group, Item, SectionLabel } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import type { Address, ReplyDetail, ReplyLanguage, ReplyStyle } from '@/lib/profile-prefs';
import type { Presentacion } from '@/lib/bloques-ricos';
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
const PRESENTATIONS: { id: Presentacion; label: string }[] = [
  { id: 'adaptativo', label: 'Adaptativo' },
  { id: 'sencillo', label: 'Sencillo' },
  { id: 'visual', label: 'Visual' },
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
  const voiceReply = useSettings((s) => s.voiceReply);
  const setVoiceReply = useSettings((s) => s.setVoiceReply);
  const processLog = useSettings((s) => s.processLog);
  const setProcessLog = useSettings((s) => s.setProcessLog);
  return (
    <Screen>
      <BackHeader title="Preferencias" subtitle="Cómo quieres que responda y se comporte el asistente" />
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
          <Item
            icon="palette"
            title="Estilo de respuesta"
            subtitle="Adaptativo: elige el formato según lo que preguntas (tarjetas, tablas para comparar, listas para marcar). Sencillo: solo texto. Visual: más tarjetas. Solo modelos de la nube."
          >
            <View style={{ marginTop: 10 }}>
              <Chips values={PRESENTATIONS} value={prefs.presentation ?? 'adaptativo'} onPick={(presentation) => setPrefs({ presentation })} />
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
          <Item
            icon="chat"
            title="Responder en voz alta"
            subtitle="Si envías algo dictado, el asistente contesta también en voz"
            onPress={() => setVoiceReply(!voiceReply)}
            end={<Switch isSelected={voiceReply} onSelectedChange={setVoiceReply} />}
          />
          <Item
            icon="spark"
            title="Bitácora de proceso"
            subtitle="Pasos breves de lo que hizo la app al responder (modelo, documentos, internet, herramientas); se guardan con el mensaje"
            onPress={() => setProcessLog(!processLog)}
            end={<Switch isSelected={processLog} onSelectedChange={setProcessLog} />}
          />
          <Item icon="globe" title="Búsqueda en internet" subtitle="DuckDuckGo, Gemini o Google, y comparar" onPress={() => router.push('/search')} />
        </Group>
      </ScrollView>
    </Screen>
  );
}
