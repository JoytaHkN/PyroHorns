/** Elegir con qué modelo se genera el material extra: el del teléfono, o uno de la nube con su llave (o gratis). */
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Chip } from '@/components/premium';
import { T } from '@/components/text';
import { availableChoices, choiceName, type Choice } from '@/lib/materia-modelos';

export function ModeloPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const [choices, setChoices] = useState<Choice[] | null>(null);
  const [open, setOpen] = useState(false);
  const [onlyFree, setOnlyFree] = useState(false);
  useEffect(() => {
    if (open && !choices) void availableChoices().then(setChoices, () => setChoices([]));
  }, [open, choices]);
  const shown = (choices ?? []).filter((c) => !onlyFree || c.free);
  const groups = [...new Set(shown.map((c) => c.group))];
  const picked = (choices ?? []).find((c) => c.id === value);
  return (
    <View style={{ gap: 6 }}>
      <Chip label={`🤖 ${value ? choiceName(value) : 'El del chat (del teléfono)'}${picked?.cloud ? ' ☁️' : ''}`} soft onPress={() => setOpen((v) => !v)} />
      {open ? (
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            <Chip label="El del chat" soft={value !== ''} onPress={() => (onChange(''), setOpen(false))} />
            <Chip label={onlyFree ? '🆓 Solo gratis ✓' : '🆓 Solo gratis'} soft={!onlyFree} onPress={() => setOnlyFree((v) => !v)} />
          </View>
          {choices === null ? <T size={12} tone="muted">Buscando modelos…</T> : null}
          {choices && !shown.length ? <T size={12} tone="muted">No hay modelos con esa condición. Los de la nube aparecen al guardar su llave en Ajustes → Agente en la nube.</T> : null}
          {groups.map((g) => (
            <View key={g} style={{ gap: 4 }}>
              <T size={12} weight="semibold">{g}</T>
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                {shown.filter((c) => c.group === g).slice(0, 30).map((c) => (
                  <Chip key={c.id} label={`${c.label}${c.cloud ? ' ☁️' : ''}${c.free && c.cloud ? ' 🆓' : ''}`} soft={value !== c.id} onPress={() => (onChange(c.id), setOpen(false))} />
                ))}
              </View>
            </View>
          ))}
          <T size={11} tone="muted">☁️ El texto de tu materia se envía a esa empresa para que lo resuma. Los del teléfono no sacan nada de aquí.</T>
        </View>
      ) : null}
    </View>
  );
}
