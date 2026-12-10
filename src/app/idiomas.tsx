import { router } from 'expo-router';
import { Linking, ScrollView } from 'react-native';
import { Collapsible, Group, Item, SectionLabel } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { LANGUAGES, METHODS, RESOURCES } from '@/data/idiomas';
import { studyQueue } from '@/lib/srs';
import { useIdiomas } from '@/store/idiomas';
import { useState } from 'react';
import { dayTitle } from '@/lib/note-tools';

const FLAGS: Record<string, string> = { en: '🇺🇸', zh: '🇨🇳', ru: '🇷🇺', de: '🇩🇪', fr: '🇫🇷' };

/** Idiomas: inglés, chino, ruso, alemán y francés explicados desde el español de Chile. */
export default function Idiomas() {
  const cards = useIdiomas((s) => s.cards);
  const days = useIdiomas((s) => s.days);
  const [open, setOpen] = useState<string | null>(null);
  const today = dayTitle(new Date());
  const now = Date.now();
  return (
    <Screen>
      <BackHeader title="Idiomas" subtitle="Para hispanohablantes de Chile" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 8 }}>
        <T size={13} tone="muted">
          Repaso espaciado, sonidos explicados desde tu forma de hablar y calificación de tu pronunciación. En inglés la pronunciación va escrita; en los otros además se oye. Hoy repasaste {days[today] ?? 0} tarjetas.
        </T>
        <Group>
          {LANGUAGES.map((l, i) => {
            const due = studyQueue(l.phrases.map((p) => p.id), cards, now).length;
            const learned = l.phrases.filter((p) => cards[p.id]).length;
            return (
              <Item
                key={l.id}
                first={i === 0}
                icon="chat"
                tile={<T size={28}>{FLAGS[l.id]}</T>}
                title={`${l.name} · ${l.native}`}
                subtitle={`${due ? `${due} para estudiar hoy` : 'Al día'} · ${learned} de ${l.phrases.length} frases vistas`}
                onPress={() => router.push({ pathname: '/idioma', params: { id: l.id } })}
              />
            );
          })}
        </Group>
        <SectionLabel>Cómo se estudia</SectionLabel>
        <Collapsible title="Los métodos que usa este apartado" detail="Repaso espaciado, recuerdo activo, pares mínimos…" open={open === 'm'} onToggle={() => setOpen(open === 'm' ? null : 'm')}>
          {METHODS.map((m) => (
            <T key={m.title} size={13}>
              <T size={13} weight="semibold">{`${m.title}: `}</T>
              {m.how}
            </T>
          ))}
        </Collapsible>
        <Collapsible title="Más recursos" detail="Listas de la comunidad" open={open === 'r'} onToggle={() => setOpen(open === 'r' ? null : 'r')}>
          {RESOURCES.map((r) => (
            <Item key={r.url} first icon="globe" title={r.label} onPress={() => void Linking.openURL(r.url)} />
          ))}
        </Collapsible>
      </ScrollView>
    </Screen>
  );
}
