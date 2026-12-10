import { router, useLocalSearchParams } from 'expo-router';
import { createElement, useEffect, useState, type ComponentType } from 'react';
import { Linking, Platform, ScrollView, View } from 'react-native';
import { WebView as NativeWebView } from 'react-native-webview';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Tile3D } from '@/components/icons';
import { Group, Item, SectionLabel } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { deleteArtifact, listArtifacts, readArtifact, type Artifact } from '@/lib/artifacts';
import { useIncoming } from '@/store/incoming';

/** Con una dirección propia la página puede guardar sus datos (localStorage). */
const BASE = 'https://artefacto.local/';
const WebView = NativeWebView as unknown as ComponentType<Record<string, unknown>>;

const IDEAS = [
  { emoji: '✅', label: 'Lista de control', ask: 'Crea una sola página HTML (con su CSS y JavaScript dentro) con una lista de control para repasar un examen, que recuerde lo marcado. Tema: ' },
  { emoji: '📊', label: 'Gráfico', ask: 'Crea una sola página HTML con un gráfico dibujado en SVG, sin librerías, de estos datos: ' },
  { emoji: '📘', label: 'Guía', ask: 'Crea una sola página HTML, ordenada y agradable en el teléfono, que explique: ' },
  { emoji: '🎮', label: 'Juego', ask: 'Crea una sola página HTML con un juego sencillo que se juegue tocando la pantalla: ' },
];

/** Artefactos: lo que los modelos escriben como página, para abrirlo y usarlo. */
export default function Artefactos() {
  const { file } = useLocalSearchParams<{ file?: string }>();
  return file ? <Viewer key={file} file={file} /> : <Gallery />;
}

function Gallery() {
  const [list, setList] = useState<Artifact[]>(listArtifacts);
  const path = useLocalSearchParams().file;
  useEffect(() => setList(listArtifacts()), [path]);
  const remove = (a: Artifact) =>
    Alert.alert(`¿Borrar «${a.name}»?`, 'No se puede deshacer.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Borrar', style: 'destructive', onPress: () => (deleteArtifact(a.file), setList(listArtifacts())) },
    ]);
  const start = (ask: string) => {
    useIncoming.getState().setDraft(ask);
    router.navigate('/chat');
  };
  return (
    <Screen>
      <BackHeader title="Artefactos" subtitle="Páginas hechas por tus modelos" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
        {list.length ? (
          <Group>
            {list.map((a, i) => (
              <Item key={a.file} first={i === 0} icon="box" tile={<Tile3D emoji="🧩" size={38} />} title={a.name} subtitle="Mantén pulsado para borrar" onPress={() => router.push({ pathname: '/artefactos', params: { file: a.file } })} onLongPress={() => remove(a)} />
            ))}
          </Group>
        ) : (
          <Glass raised style={{ borderRadius: 22, padding: 16, gap: 8 }}>
            <T weight="semibold">Aún no hay ninguno</T>
            <T size={13} tone="muted">Cuando una respuesta traiga una página o un dibujo (HTML o SVG), toca «Ver» y quedará guardado aquí.</T>
          </Glass>
        )}
        <SectionLabel>Crear uno</SectionLabel>
        <Group>
          {IDEAS.map((idea, i) => (
            <Item key={idea.label} first={i === 0} icon="spark" tile={<Tile3D emoji={idea.emoji} size={34} />} title={idea.label} subtitle="Se abre el chat con el pedido listo para completar" onPress={() => start(idea.ask)} />
          ))}
        </Group>
        <T size={11} tone="muted">Los modelos del teléfono hacen páginas sencillas; para algo más elaborado usa un modelo de la nube o el Taller.</T>
      </ScrollView>
    </Screen>
  );
}

function Viewer({ file }: { file: string }) {
  const [html, setHtml] = useState<string | null>(null);
  useEffect(() => void readArtifact(file).then(setHtml, () => setHtml('<p>No se pudo abrir.</p>')), [file]);
  return (
    <Screen>
      <BackHeader title={decodeURIComponent(file).replace(/\.html$/, '')} />
      <View style={{ flex: 1, margin: 8, borderRadius: 18, overflow: 'hidden', backgroundColor: '#fff' }}>
        {html === null ? null : Platform.OS === 'web' ? (
          // El marco aislado deja correr la página sin acceso a la app.
          createElement('iframe', { srcDoc: html, sandbox: 'allow-scripts', style: { flex: 1, border: 0, width: '100%', height: '100%' } })
        ) : (
          <WebView
            source={{ html: /<meta[^>]+viewport/i.test(html) ? html : `<meta name="viewport" content="width=device-width, initial-scale=1">${html}`, baseUrl: BASE }}
            originWhitelist={['*']}
            javaScriptEnabled
            domStorageEnabled
            setSupportMultipleWindows={false}
            style={{ flex: 1 }}
            // Los enlaces se abren en el navegador; el artefacto se queda donde está.
            onShouldStartLoadWithRequest={(r: { url: string }) => (/^https?:/.test(r.url) && !r.url.startsWith(BASE) ? (void Linking.openURL(r.url), false) : true)}
          />
        )}
      </View>
    </Screen>
  );
}
