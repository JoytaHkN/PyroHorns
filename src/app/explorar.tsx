import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
import { openFiles } from '@/lib/files-app';
import { desktop } from '@/lib/desktop';
import { Group, Item, SectionLabel } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { Icon } from '@/components/icons';
import { T } from '@/components/text';
import { TileGrid, type Tile } from '@/components/tiles';
import { useGlass } from '@/components/glass';
import { usePalette } from '@/theme/use-palette';
import { fonts } from '@/theme/tokens';

type ExplorarTile = Tile & { group: string };

const terminal = () => router.push('/terminal/debian');

const ALL_ITEMS: ExplorarTile[] = [
  { key: 'taller', emoji: '🛠️', label: 'Taller', hint: 'Código con IA', onPress: () => router.push('/taller'), group: 'dev' },
  { key: 'terminal', emoji: '⌨️', label: 'Terminal', hint: 'Linux en el móvil', onPress: terminal, group: 'dev' },
  { key: 'modelo3d', emoji: '🧊', label: 'Modelo 3D', hint: 'OpenSCAD', onPress: () => router.push('/modelo3d'), group: 'dev' },
  { key: 'artefactos', emoji: '🧩', label: 'Artefactos', hint: 'Páginas generadas', onPress: () => router.push('/artefactos'), group: 'dev' },
  { key: 'habilidades', emoji: '✨', label: 'Habilidades', hint: 'Skills para Claude', onPress: () => router.push('/habilidades'), group: 'dev' },
  { key: 'cuadernos', emoji: '📓', label: 'Cuadernos', hint: 'NotebookLM local', onPress: () => router.push('/cuadernos'), group: 'learn' },
  { key: 'idiomas', emoji: '🌍', label: 'Idiomas', hint: 'Inglés y más', onPress: () => router.push('/idiomas'), group: 'learn' },
  { key: 'supervivencia', emoji: '🏕️', label: 'Supervivencia', hint: 'Sin internet', onPress: () => router.push('/supervivencia'), group: 'learn' },
  { key: 'materia', emoji: '☁️', label: 'Materia Drive', hint: 'Desde Drive', onPress: () => router.push('/materia-drive'), group: 'learn' },
  { key: 'notas', emoji: '📝', label: 'Notas', onPress: () => router.push('/agenda'), group: 'daily' },
  { key: 'agenda', emoji: '📅', label: 'Agenda', onPress: () => router.push('/calendario'), group: 'daily' },
  { key: 'finanzas', emoji: '💰', label: 'Finanzas', onPress: () => router.push('/finanzas'), group: 'daily' },
  { key: 'salud', emoji: '❤️', label: 'Salud', onPress: () => router.push('/salud'), group: 'daily' },
  { key: 'archivos', emoji: '📁', label: 'Archivos', onPress: () => openFiles(), group: 'daily' },
  { key: 'escaner', emoji: '📷', label: 'Escáner', onPress: () => router.push('/escaner'), group: 'daily' },
  { key: 'firmas', emoji: '✍️', label: 'Firmas', onPress: () => router.push('/sellos'), group: 'daily' },
  { key: 'transcribir', emoji: '🎙️', label: 'Transcribir', onPress: () => router.push('/transcribir'), group: 'daily' },
  { key: 'transmitir', emoji: '📺', label: 'Transmitir', onPress: () => router.push('/transmitir'), group: 'system' },
  { key: 'descargar-imagenes', emoji: '🖼️', label: 'Descargar imágenes', onPress: () => router.push('/descargar-imagenes'), group: 'system' },
  { key: 'borrar-datos', emoji: '🧹', label: 'Borrar mis datos', onPress: () => router.push('/borrar-datos'), group: 'system' },
  { key: 'proyectos', emoji: '🗂️', label: 'Proyectos', onPress: () => router.push('/proyectos'), group: 'system' },
  { key: 'instalar', emoji: '📦', label: 'Instalar todo', onPress: () => router.push('/instalar'), group: 'system' },
  { key: 'servidores-modelos', emoji: '🖥️', label: 'Servidores de modelos', onPress: () => router.push('/servidores-modelos'), group: 'system' },
  { key: 'fotos-pro', emoji: '🖼️', label: 'Fotos pro', onPress: () => router.push('/fotos-pro'), group: 'system' },
  { key: 'compartir-cerca', emoji: '📡', label: 'Compartir cerca', onPress: () => router.push('/compartir-cerca'), group: 'system' },
  { key: 'torrents', emoji: '🧲', label: 'Torrents', onPress: () => router.push('/torrents'), group: 'system' },
  { key: 'mi-pc', emoji: '🖥️', label: 'Mi PC', onPress: () => router.push('/mi-pc'), group: 'system' },
  { key: 'nubes', emoji: '☁️', label: 'Nubes', onPress: () => router.push('/nubes'), group: 'system' },
  { key: 'conectores', emoji: '🔌', label: 'Conectores', onPress: () => router.push('/conectores'), group: 'system' },
  { key: 'uso', emoji: '📊', label: 'Uso', onPress: () => router.push('/uso'), group: 'system' },
  { key: 'diagnostico', emoji: '🩺', label: 'Diagnóstico', onPress: () => router.push('/diagnostico'), group: 'system' },
  { key: 'mis-repos', emoji: '🗂️', label: 'Mis repos', onPress: () => router.push('/mis-repos'), group: 'system' },
  { key: 'agentes-cli', emoji: '🤖', label: 'Agentes CLI', onPress: () => router.push('/agentes-cli'), group: 'system' },
  { key: 'ajustes', emoji: '⚙️', label: 'Ajustes', onPress: () => router.push('/settings'), group: 'system' },
];

const DESKTOP_LABELS = new Set(['Taller', 'Habilidades', 'Artefactos', 'Idiomas', 'Notas', 'Finanzas', 'Supervivencia', 'Uso', 'Ajustes', 'Ciberseguridad']);

export default function Explorar() {
  const pal = usePalette();
  const look = useGlass();
  const [q, setQ] = useState('');
  const { width } = useWindowDimensions();
  const cols: 3 | 4 = width >= 400 ? 4 : 3;

  const items = desktop ? ALL_ITEMS.filter((it) => DESKTOP_LABELS.has(it.label)) : ALL_ITEMS;
  const term = q.trim().toLowerCase();
  const filtered = term ? items.filter((it) => it.label.toLowerCase().includes(term) || it.hint?.toLowerCase().includes(term)) : null;

  const cyber = [
    { title: 'Ciberseguridad', subtitle: 'Ingeniería en Ciberseguridad · Iplacex · malla completa', onPress: () => router.push('/ciberseguridad') },
    { title: 'Auditoría de proyectos', subtitle: 'TruffleHog, Trivy, Floorplan, OSV, Lynis y Nmap', onPress: () => router.push('/auditoria') },
    { title: 'Privacidad', subtitle: 'Apps instaladas y análisis de APK sin instalarlo', onPress: () => router.push('/privacidad') },
  ];

  return (
    <Screen tabs>
      <BackHeader title="Explorar" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}>
        <View
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: look.chip, borderRadius: 14, borderWidth: 1, borderColor: look.border, paddingHorizontal: 12 }}
        >
          <Icon name="search" size={18} color={pal.muted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Buscar funciones"
            accessibilityLabel="Buscar funciones"
            placeholderTextColor={pal.muted}
            style={{ flex: 1, color: pal.text, fontFamily: fonts.ui, fontSize: 15, paddingVertical: 8, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) } as object}
          />
        </View>

        {filtered ? (
          filtered.length === 0 ? (
            <T size={13} tone="muted">Sin resultados</T>
          ) : (
            <TileGrid items={filtered} columns={3} />
          )
        ) : (
          <>
            <SectionLabel>Ciberseguridad y auditoría</SectionLabel>
            <Group>
              {cyber.map((it, i) => (
                <Item key={it.title} first={i === 0} icon={i === 0 ? 'chip' : i === 1 ? 'search' : 'lock'} title={it.title} subtitle={it.subtitle} onPress={it.onPress} />
              ))}
            </Group>

            <SectionLabel>Desarrollo y creación</SectionLabel>
            <TileGrid items={items.filter((it) => it.group === 'dev')} columns={cols} />

            <SectionLabel>Aprendizaje</SectionLabel>
            <TileGrid items={items.filter((it) => it.group === 'learn')} columns={cols} />

            <SectionLabel>Productividad</SectionLabel>
            <TileGrid items={items.filter((it) => it.group === 'daily')} columns={cols} />

            <SectionLabel>Medios, conectividad y sistema</SectionLabel>
            <TileGrid items={items.filter((it) => it.group === 'system')} columns={cols} />
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
