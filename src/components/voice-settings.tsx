/** Tipo de voz con la que se leen las respuestas (P44, P47): voces de PyroHorns o del teléfono, velocidad y tono. */
import { useEffect, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { openTtsSettings, ttsReport } from '@pyrohorns/llama';
import { APP_VOICES, BUNDLED_VOICE, type AppVoice } from '@/data/voices';
import { appVoiceInstalled, removeAppVoice } from '@/lib/voice/app-voices';
import { listSpanishVoices, speakText } from '@/lib/voice/speak';
import {
  SPEECH_PITCHES,
  SPEECH_RATES,
  SYSTEM_VOICE,
  appChoice,
  appVoiceKey,
  engineLabel,
  pitchLabel,
  rateLabel,
  type TtsReport,
  type VoiceOption,
} from '@/lib/voice/voices';
import { useSettings } from '@/store/settings';
import { downloadVoice, stopVoiceDownload, useVoiceDownloads } from '@/store/voice-downloads';
import { usePalette } from '@/theme/use-palette';
import { Collapsible, PlasmaTag } from './list';
import { T } from './text';

const SAMPLE = 'Hola, soy PyroHorns. Así suena mi voz.';

interface RowProps {
  title: string;
  detail?: string;
  chosen: boolean;
  onPress: () => void;
  onLongPress?: () => void;
  /** Texto a la derecha cuando no es la elegida. */
  action?: string;
}

function Row({ title, detail, chosen, onPress, onLongPress, action }: RowProps) {
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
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
      {!chosen && action ? (
        <T size={13} weight="semibold">
          {action}
        </T>
      ) : null}
    </Pressable>
  );
}

function Heading({ children }: { children: string }) {
  return (
    <T size={12} tone="muted">
      {children}
    </T>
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

/** Una voz de PyroHorns: se descarga, se elige (por hablante si trae varios) o se borra. */
function AppVoiceRows({ voice, selected, choose }: { voice: AppVoice; selected: { id: string; speaker: number } | null; choose: (key: string) => void }) {
  const active = useVoiceDownloads((s) => (s.active?.id === voice.id ? s.active : null));
  const [, setRemoved] = useState(0);
  const bundled = voice.id === BUNDLED_VOICE;
  const installed = bundled || appVoiceInstalled(voice.id);

  if (!installed || active) {
    const progress = active
      ? active.checking
        ? 'Comprobando…'
        : `Descargando ${Math.min(99, Math.round((active.done / active.total) * 100))} % · toca para detener`
      : `${voice.megabytes} MB · ${voice.license}`;
    return (
      <Row
        title={voice.name}
        detail={progress}
        chosen={false}
        action={active ? 'Detener' : 'Descargar'}
        onPress={active ? stopVoiceDownload : () => void downloadVoice(voice)}
      />
    );
  }
  const remove = () => {
    removeAppVoice(voice.id);
    if (selected?.id === voice.id) choose(appVoiceKey(BUNDLED_VOICE));
    setRemoved((n) => n + 1);
  };
  const speakers = voice.speakers.length ? voice.speakers : [''];
  return (
    <>
      {speakers.map((speaker, i) => (
        <Row
          key={i}
          title={speaker ? `${voice.name} · ${speaker}` : voice.name}
          detail={`${bundled ? 'incluida' : 'descargada · mantén pulsado para borrar'} · ${voice.license}`}
          chosen={selected?.id === voice.id && selected.speaker === i}
          onPress={() => choose(appVoiceKey(voice.id, i))}
          onLongPress={bundled ? undefined : remove}
        />
      ))}
    </>
  );
}

export function VoiceSettings() {
  const [open, setOpen] = useState(false);
  const [voices, setVoices] = useState<VoiceOption[] | null>(null);
  const [engine, setEngine] = useState<string | null>(null);
  const downloadError = useVoiceDownloads((s) => s.error);
  const android = Platform.OS === 'android';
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
  const own = android ? appChoice(voice, BUNDLED_VOICE) : null;
  const current = own
    ? (APP_VOICES.find((v) => v.id === own.id)?.name ?? 'Voz de PyroHorns')
    : (voices?.find((v) => v.id === voice)?.label ?? 'Voz del teléfono');

  return (
    <Collapsible
      title="Tipo de voz"
      detail={`${current} · velocidad ${rateLabel(rate).toLowerCase()} · tono ${pitchLabel(pitch).toLowerCase()}`}
      open={open}
      onToggle={() => setOpen(!open)}
    >
      <Chips label="Velocidad" options={SPEECH_RATES} value={rate} onChange={(speechRate) => choose({ speechRate })} />
      <Chips label="Tono" options={SPEECH_PITCHES} value={pitch} onChange={(speechPitch) => choose({ speechPitch })} />
      {android ? (
        <View>
          <Heading>Voces de PyroHorns · sin internet después de descargarlas</Heading>
          {APP_VOICES.map((v) => (
            <AppVoiceRows key={v.id} voice={v} selected={own} choose={(speechVoice) => choose({ speechVoice })} />
          ))}
          {downloadError ? <T size={12}>{downloadError}</T> : null}
        </View>
      ) : null}
      <View>
        <Heading>{`Voces del teléfono${engine ? ` · motor: ${engine}` : ''}`}</Heading>
        <Row
          title="Voz del teléfono"
          detail="La predeterminada para el español"
          chosen={!own && !voices?.some((v) => v.id === voice)}
          onPress={() => choose({ speechVoice: SYSTEM_VOICE })}
        />
        {voices?.map((v) => (
          <Row key={v.id} title={v.label} detail={v.detail} chosen={!own && v.id === voice} onPress={() => choose({ speechVoice: v.id })} />
        ))}
        {voices === null ? <Heading>Buscando voces…</Heading> : null}
      </View>
      {Platform.OS === 'android' ? (
        <Row
          title="Cambiar de motor o añadir voces"
          detail="Solo para las voces del teléfono. Tras cambiar de motor, fuerza la detención de PyroHorns en los ajustes de apps."
          chosen={false}
          onPress={() => openTtsSettings()}
        />
      ) : null}
    </Collapsible>
  );
}
