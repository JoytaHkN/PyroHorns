/** Tipo de voz con la que se leen las respuestas (P44, P47): voces de PyroHorns o del teléfono, velocidad y tono. */
import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { APP_VOICES, BUNDLED_VOICE, speakerOf, type AppVoice } from '@/data/voices';
import { appVoiceInstalled, removeAppVoice } from '@/lib/voice/app-voices';
import { speakText } from '@/lib/voice/speak';
import { SPEECH_PITCHES, SPEECH_RATES, appVoiceKey, ownVoiceChoice, pitchLabel, rateLabel } from '@/lib/voice/voices';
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

export function Row({ title, detail, chosen, onPress, onLongPress, action }: RowProps) {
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

export function Heading({ children }: { children: string }) {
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

/** Una voz de PyroHorns: se descarga, se elige o se borra (mantener pulsado). */
function AppVoiceRows({ voice, selected, choose }: { voice: AppVoice; selected: { id: string; speaker: number } | null; choose: (key: string) => void }) {
  const active = useVoiceDownloads((s) => (s.active?.id === voice.id ? s.active : null));
  const [, setRemoved] = useState(0);
  const bundled = voice.id === BUNDLED_VOICE;
  const installed = appVoiceInstalled(voice.id);

  if ((!bundled && !installed) || active) {
    const progress = active
      ? active.checking
        ? 'Comprobando…'
        : `Descargando ${Math.min(99, Math.round((active.done / active.total) * 100))} % · toca para detener`
      : `${voice.megabytes} MB · ${voice.license}`;
    return (
      <Row
        title={`${voice.name} · ${voice.speakers.map((s) => s.label).join(' y ')}`}
        detail={voice.note ? `${progress} · ${voice.note}` : progress}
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
  const current = selected?.id === voice.id ? speakerOf(voice, selected.speaker).sid : null;
  return (
    <>
      {voice.speakers.map((speaker) => (
        <Row
          key={speaker.sid}
          title={`${voice.name} · ${speaker.label}`}
          detail={[bundled ? (installed ? 'incluida' : 'incluida · se prepara al usarla') : 'descargada · mantén pulsado para borrar', voice.license, voice.note]
            .filter(Boolean)
            .join(' · ')}
          chosen={current === speaker.sid}
          onPress={() => choose(appVoiceKey(voice.id, speaker.sid))}
          onLongPress={bundled ? undefined : remove}
        />
      ))}
    </>
  );
}

/**
 * Solo las voces de PyroHorns (decidido el 2026-11-30: las del teléfono no gustaron). La voz del teléfono queda únicamente
 * como respaldo interno si una propia no puede leer.
 */
export function VoiceSettings() {
  const [open, setOpen] = useState(false);
  const downloadError = useVoiceDownloads((s) => s.error);
  const voice = useSettings((s) => s.speechVoice);
  const rate = useSettings((s) => s.speechRate);
  const pitch = useSettings((s) => s.speechPitch);
  const setSpeech = useSettings((s) => s.setSpeech);

  // Cada cambio se oye al momento.
  const choose = (change: Parameters<typeof setSpeech>[0]) => {
    setSpeech(change);
    speakText(SAMPLE);
  };
  const own = ownVoiceChoice(voice);
  const currentVoice = APP_VOICES.find((v) => v.id === own.id);
  const current = currentVoice?.name ?? 'Voz de PyroHorns';
  // Elegida pero no descargada: se dice en el resumen en vez de parecer lista.
  const missing = currentVoice && currentVoice.id !== BUNDLED_VOICE && !appVoiceInstalled(currentVoice.id);

  if (Platform.OS !== 'android') return null;
  return (
    <Collapsible
      title="Tipo de voz"
      detail={`${current}${missing ? ' (sin descargar)' : ''} · velocidad ${rateLabel(rate).toLowerCase()} · tono ${pitchLabel(pitch).toLowerCase()}`}
      open={open}
      onToggle={() => setOpen(!open)}
    >
      <Chips label="Velocidad" options={SPEECH_RATES} value={rate} onChange={(speechRate) => choose({ speechRate })} />
      <Chips label="Tono" options={SPEECH_PITCHES} value={pitch} onChange={(speechPitch) => choose({ speechPitch })} />
      <View>
        <Heading>Voces de PyroHorns · sin internet después de descargarlas</Heading>
        {APP_VOICES.map((v) => (
          <AppVoiceRows key={v.id} voice={v} selected={own} choose={(speechVoice) => choose({ speechVoice })} />
        ))}
        {downloadError ? <T size={12}>{downloadError}</T> : null}
      </View>
    </Collapsible>
  );
}
