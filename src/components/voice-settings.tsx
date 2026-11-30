/** Tipo de voz con la que se leen las respuestas (P44): voz del teléfono, velocidad y tono. */
import { useEffect, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { openTtsSettings, ttsReport } from '@pyrohorns/llama';
import { listSpanishVoices, speakText } from '@/lib/voice/speak';
import { SPEECH_PITCHES, SPEECH_RATES, engineLabel, pitchLabel, rateLabel, type TtsReport, type VoiceOption } from '@/lib/voice/voices';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';
import { Collapsible, PlasmaTag } from './list';
import { T } from './text';

const SAMPLE = 'Hola, soy PyroHorns. Así suena mi voz.';

function Row({ title, detail, chosen, onPress }: { title: string; detail?: string; chosen: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: chosen }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, opacity: pressed ? 0.6 : 1 })}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <T size={14}>{title}</T>
        {detail ? (
          <T size={11} tone="muted">
            {detail}
          </T>
        ) : null}
      </View>
      {chosen ? <PlasmaTag>Elegida</PlasmaTag> : null}
    </Pressable>
  );
}

function Chips({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: number; label: string }[];
  value: number;
  onChange: (v: number) => void;
}) {
  const pal = usePalette();
  return (
    <View style={{ gap: 6 }}>
      <T size={12} tone="muted">
        {label}
      </T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {options.map((o) => (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityLabel={`${label}: ${o.label}`}
            accessibilityState={{ selected: value === o.value }}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 8,
              borderRadius: 999,
              borderWidth: 1,
              borderColor: value === o.value ? pal.ink : pal.line,
              backgroundColor: value === o.value ? pal.surface2 : 'transparent',
            }}
          >
            <T size={13} weight={value === o.value ? 'semibold' : undefined}>
              {o.label}
            </T>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function VoiceSettings() {
  const [open, setOpen] = useState(false);
  const [voices, setVoices] = useState<VoiceOption[] | null>(null);
  const [engine, setEngine] = useState<string | null>(null);
  const voice = useSettings((s) => s.speechVoice);
  const rate = useSettings((s) => s.speechRate);
  const pitch = useSettings((s) => s.speechPitch);
  const setSpeech = useSettings((s) => s.setSpeech);

  // Se vuelve a leer al abrir: el usuario puede haber instalado voces desde los ajustes del teléfono.
  useEffect(() => {
    void listSpanishVoices().then(setVoices);
    if (open && Platform.OS === 'android') {
      void ttsReport('')
        .then((json) => setEngine(engineLabel(JSON.parse(json) as TtsReport)))
        .catch(() => setEngine(null));
    }
  }, [open]);

  // Cada cambio se oye al momento.
  const choose = (change: Parameters<typeof setSpeech>[0]) => {
    setSpeech(change);
    speakText(SAMPLE);
  };
  const current = voices?.find((v) => v.id === voice)?.label ?? 'Voz del teléfono';

  return (
    <Collapsible
      title="Tipo de voz"
      detail={`${current} · velocidad ${rateLabel(rate).toLowerCase()} · tono ${pitchLabel(pitch).toLowerCase()}`}
      open={open}
      onToggle={() => setOpen(!open)}
    >
      <Chips label="Velocidad" options={SPEECH_RATES} value={rate} onChange={(speechRate) => choose({ speechRate })} />
      <Chips label="Tono" options={SPEECH_PITCHES} value={pitch} onChange={(speechPitch) => choose({ speechPitch })} />
      <View>
        <Row
          title="Voz del teléfono"
          detail="La predeterminada para el español"
          chosen={!voices?.some((v) => v.id === voice)}
          onPress={() => choose({ speechVoice: null })}
        />
        {voices?.map((v) => (
          <Row key={v.id} title={v.label} detail={v.detail} chosen={v.id === voice} onPress={() => choose({ speechVoice: v.id })} />
        ))}
      </View>
      <T size={11} tone="muted">
        {voices === null ? 'Buscando voces…' : `${voices.length} voces en español${engine ? ` · motor: ${engine}` : ''}.`}
      </T>
      {Platform.OS === 'android' ? (
        <Row
          title="Cambiar de motor o añadir voces"
          detail="Abre «Texto a voz» del teléfono. Si todas suenan igual, el motor tiene una sola voz. Tras cambiarlo, cierra y abre PyroHorns."
          chosen={false}
          onPress={() => openTtsSettings()}
        />
      ) : null}
    </Collapsible>
  );
}
