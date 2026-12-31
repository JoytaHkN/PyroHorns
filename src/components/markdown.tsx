import { linuxState, terminalPaste } from '@pyrohorns/llama/src/terminal';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useToast } from 'heroui-native';
import { memo, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { isArtifact, saveArtifact } from '@/lib/artifacts';
import { leerComparar, leerDetalles, leerLista, leerTarjetas } from '@/lib/bloques-ricos';
import { log } from '@/lib/log';
import { useSettings } from '@/store/settings';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';
import { Icon } from './icons';
import { CompararBloque, ListaBloque, TarjetasBloque } from './bloques-ricos';
import { ImageViewer } from './image-viewer';
import { parseBlocks, parseInline, tableColumnWidths, type Block, type Inline, type ListItem } from './markdown-parse';
import { T } from './text';
import { DiagramaBloque, GraficoBloque, LineaTiempoBloque } from './bloques-visuales';
import { DiagramaAnimado } from './pagina-animada';
import { seecodeDeChat } from '@/lib/animacion';
import { leerDiagrama, leerGrafico, leerLineaTiempo } from '@/lib/bloques-visuales';

export const openUrl = (url: string) => {
  Linking.openURL(url).catch((e: unknown) => log.warn('link.open_failed', { error: String(e).slice(0, 80) }));
};

/** Imagen remota: no se descarga hasta que la tocas (S10-B). */
export function RemoteImage({ alt, url }: { alt: string; url: string }) {
  const pal = usePalette();
  // Las del propio teléfono (generadas, P85) no salen a internet: se muestran ya.
  const [loaded, setLoaded] = useState(() => url.startsWith('file://'));
  const [ratio, setRatio] = useState(16 / 9);
  const [open, setOpen] = useState(false);
  if (!loaded)
    return (
      <Pressable
        onPress={() => setLoaded(true)}
        accessibilityRole="button"
        accessibilityLabel={`Cargar imagen${alt ? `: ${alt}` : ''}`}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          padding: 10,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: pal.line,
          backgroundColor: pressed ? pal.surface2 : 'transparent',
        })}
      >
        <Icon name="down" size={16} color={pal.muted} />
        <T size={13} tone="muted" style={{ flex: 1 }} numberOfLines={2}>
          {alt ? `Imagen: ${alt}` : 'Imagen'} · toca para cargar
        </T>
      </Pressable>
    );
  const image = (
    <Image
      source={{ uri: url }}
      accessibilityLabel={alt || 'Imagen'}
      onLoad={(e) => {
        const { width, height } = e.nativeEvent.source;
        if (width && height) setRatio(width / height);
      }}
      style={{ width: '100%', aspectRatio: ratio, borderRadius: 12, backgroundColor: pal.surface2 }}
      resizeMode="contain"
    />
  );
  // Las generadas en el teléfono se abren a pantalla completa para guardarlas o compartirlas.
  if (!url.startsWith('file://')) return image;
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="imagebutton" accessibilityLabel={`Ampliar imagen${alt ? `: ${alt}` : ''}`}>
        {image}
      </Pressable>
      {open ? <ImageViewer url={url} alt={alt} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

// memo: mientras llega una respuesta larga solo cambia el último bloque; los anteriores no se vuelven a dibujar.
// A la izquierda salvo que se pida `justify` (solo párrafos de prosa, nunca títulos); ver theme/justify.ts.
const Paragraph = memo(function Paragraph({
  text,
  heading,
  selectable,
  justify,
  strong,
}: {
  text: string;
  heading?: number;
  selectable?: boolean | undefined;
  justify?: boolean | undefined;
  strong?: boolean;
}) {
  const pal = usePalette();
  const parts = parseInline(text);
  const images = parts.filter((p): p is Extract<Inline, { kind: 'image' }> => p.kind === 'image');
  return (
    <View style={{ gap: 8 }}>
      <T
        {...(heading ? { weight: 'bold' as const, size: heading <= 2 ? 18 : 16, accessibilityRole: 'header' as const } : {})}
        {...(strong && !heading ? { weight: 'semibold' as const } : {})}
        {...(selectable ? { selectable: true } : {})}
        {...(justify && !heading ? { justify: true } : {})}
        leading={heading ? (heading <= 2 ? 1.33 : 1.5) : 1.47}
      >
        {parts.map((p, i) => {
          switch (p.kind) {
            case 'bold':
              return (
                <Text key={i} style={{ fontFamily: fonts.uiBold }}>
                  {p.text}
                </Text>
              );
            case 'italic':
              return (
                <Text key={i} style={{ fontStyle: 'italic' }}>
                  {p.text}
                </Text>
              );
            case 'code':
              return (
                <Text key={i} style={{ fontFamily: fonts.mono, fontSize: 13, color: pal.ink, backgroundColor: pal.surface2 }}>
                  {` ${p.text} `}
                </Text>
              );
            case 'link':
              return (
                <Text
                  key={i}
                  onPress={() => openUrl(p.url)}
                  accessibilityRole="link"
                  style={{ color: pal.ink, textDecorationLine: 'underline' }}
                >
                  {p.text}
                </Text>
              );
            case 'image':
              return null;
            default:
              return p.text;
          }
        })}
      </T>
      {images.map((img, i) => (
        <RemoteImage key={i} alt={img.alt} url={img.url} />
      ))}
    </View>
  );
});

const CodeBlock = memo(function CodeBlock({ lang, text }: { lang: string; text: string }) {
  const pal = usePalette();
  const { toast } = useToast();
  const copy = () =>
    void Clipboard.setStringAsync(text).then(
      () => toast.show('Código copiado'),
      () => toast.show('No se pudo copiar'),
    );
  return (
    <View style={{ backgroundColor: pal.termBg, borderRadius: 12, padding: 12 }}>
      {/* Con letra grande los botones no caben en una fila: bajan a la siguiente en vez de salirse por la derecha. */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: 12, rowGap: 6, marginBottom: 8 }}>
        <T size={11} weight="mono" style={{ color: pal.termDim, flexShrink: 1 }}>
          {lang || 'código'}
        </T>
        {/^(sh|bash|shell|zsh|ash|console)$/i.test(lang) && linuxState('debian').installed ? (
          <Pressable
            onPress={() => {
              // Queda escrito sin Intro: se revisa y se ejecuta a mano.
              terminalPaste(text);
              router.push('/terminal/debian');
            }}
            accessibilityRole="button"
            accessibilityLabel="Enviar a la terminal"
            hitSlop={10}
          >
            <T size={12} style={{ color: pal.termFg }}>
              Enviar a la terminal
            </T>
          </Pressable>
        ) : null}
        {isArtifact(lang, text) ? (
          <Pressable
            onPress={() => router.push({ pathname: '/artefactos', params: { file: saveArtifact(text) } })}
            accessibilityRole="button"
            accessibilityLabel="Ver como artefacto"
            hitSlop={10}
          >
            <T size={12} weight="semibold" style={{ color: pal.termFg }}>
              ▶ Ver
            </T>
          </Pressable>
        ) : null}
        <Pressable
          onPress={copy}
          accessibilityRole="button"
          accessibilityLabel="Copiar código"
          hitSlop={10}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 4, opacity: pressed ? 0.6 : 1 })}
        >
          <Icon name="copy" size={14} color={pal.termFg} />
          <T size={12} style={{ color: pal.termFg }}>
            Copiar código
          </T>
        </Pressable>
      </View>
      {/* El código no se parte (descuadraría la sangría): las líneas largas se desplazan de lado dentro del bloque. */}
      <ScrollView horizontal showsHorizontalScrollIndicator keyboardShouldPersistTaps="handled">
        <T weight="mono" size={13} leading={1.46} style={{ color: pal.termFg }} selectable>
          {text}
        </T>
      </ScrollView>
    </View>
  );
});

/** Tabla con columnas a su medida; si no cabe, se desplaza de lado (solo ella). Si sobra ancho, las columnas lo llenan. */
const Table = memo(function Table({ rows, selectable }: { rows: string[][]; selectable?: boolean | undefined }) {
  const pal = usePalette();
  const scale = useSettings((s) => s.uiFontScale);
  const widths = tableColumnWidths(rows, Math.round(15 * scale));
  return (
    <View style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 12, overflow: 'hidden' }}>
      <ScrollView horizontal showsHorizontalScrollIndicator keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }}>
        <View style={{ flexGrow: 1 }}>
          {rows.map((row, r) => (
            <View key={r} style={{ flexDirection: 'row', borderTopWidth: r ? 1 : 0, borderColor: pal.line, backgroundColor: r ? 'transparent' : pal.surface2 }}>
              {row.map((cell, c) => (
                <View key={c} style={{ flexGrow: 1, flexShrink: 0, flexBasis: widths[c] ?? 0, padding: 8, borderLeftWidth: c ? 1 : 0, borderColor: pal.line }}>
                  <Paragraph text={cell} selectable={selectable} {...(r === 0 ? { strong: true } : {})} />
                </View>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
});

/** Lista con sangría francesa: la viñeta queda en su columna y las líneas que se parten se alinean con el texto, no con ella. */
const List = memo(function List({ items, selectable }: { items: ListItem[]; selectable?: boolean | undefined }) {
  const scale = useSettings((s) => s.uiFontScale);
  const step = Math.round(16 * scale);
  return (
    <View style={{ gap: 4 }}>
      {items.map((it, i) => (
        <View key={i} style={{ flexDirection: 'row', paddingLeft: it.depth * step }}>
          <T
            tone={it.ordered ? 'text' : 'muted'}
            leading={1.47}
            accessible={false}
            style={{ minWidth: Math.round((it.ordered ? 22 : 14) * scale), paddingRight: Math.round(6 * scale), textAlign: it.ordered ? 'right' : 'left' }}
          >
            {it.marker}
          </T>
          <View style={{ flex: 1 }}>
            <Paragraph text={it.text} selectable={selectable} />
          </View>
        </View>
      ))}
    </View>
  );
});

const RICO = /^(tarjetas|comparar|lista|detalles|gr[aá]fico|diagrama|l[ií]nea-tiempo|cronolog[ií]a)$/i;

/**
 * Bloques de presentación (P029): ```tarjetas, ```comparar, ```lista y ```detalles se dibujan como tarjetas; si no se pueden leer
 * (o el modelo aún los está escribiendo), salen como código, igual que antes.
 */
function BloqueRico({ lang, text, selectable, justify }: { lang: string; text: string; selectable?: boolean | undefined; justify?: boolean | undefined }) {
  const tipo = lang.toLowerCase();
  if (tipo === 'tarjetas') {
    const t = leerTarjetas(text);
    if (t) return <TarjetasBloque tarjetas={t} selectable={selectable} />;
  } else if (tipo === 'comparar') {
    const c = leerComparar(text);
    if (c) return <CompararBloque comparacion={c} selectable={selectable} />;
  } else if (tipo === 'lista') {
    const l = leerLista(text);
    if (l) return <ListaBloque casillas={l} />;
  } else if (tipo === 'detalles') {
    const d = leerDetalles(text);
    if (d) return <Detalles titulo={d.titulo} cuerpo={d.cuerpo} selectable={selectable} justify={justify} />;
  } else if (tipo === 'grafico' || tipo === 'gráfico') {
    const g = leerGrafico(text);
    if (g) return <GraficoBloque grafico={g} />;
  } else if (tipo === 'diagrama') {
    const d = leerDiagrama(text);
    // P068: animado con seecode si está instalado; si no (o mientras se dibuja), el dibujo propio.
    if (d) return <DiagramaAnimado spec={seecodeDeChat(d)} simple={<DiagramaBloque diagrama={d} />} />;
  } else {
    const h = leerLineaTiempo(text);
    if (h) return <LineaTiempoBloque hitos={h} selectable={selectable} />;
  }
  return <CodeBlock lang={lang} text={text} />;
}

/** Sección plegada: el título con ▸/▾ y, al tocarlo, su contenido en Markdown. */
function Detalles({ titulo, cuerpo, selectable, justify }: { titulo: string; cuerpo: string; selectable?: boolean | undefined; justify?: boolean | undefined }) {
  const pal = usePalette();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 12, overflow: 'hidden' }}>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${titulo}. ${open ? 'Plegar' : 'Desplegar'}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, backgroundColor: pal.surface2 }}
      >
        <T size={13} tone="muted">{open ? '▾' : '▸'}</T>
        <T size={14} weight="semibold" style={{ flex: 1 }}>{titulo}</T>
      </Pressable>
      {open ? (
        <View style={{ padding: 10, gap: 8 }}>
          <Blocks blocks={parseBlocks(cuerpo)} selectable={selectable} justify={justify} />
        </View>
      ) : null}
    </View>
  );
}

function Blocks({ blocks, selectable, justify }: { blocks: Block[]; selectable?: boolean | undefined; justify?: boolean | undefined }) {
  const pal = usePalette();
  return (
    <>
      {blocks.map((b, i) => {
        switch (b.kind) {
          case 'code':
            return RICO.test(b.lang) ? <BloqueRico key={i} lang={b.lang} text={b.text} selectable={selectable} justify={justify} /> : <CodeBlock key={i} lang={b.lang} text={b.text} />;
          case 'table':
            return <Table key={i} rows={b.rows} selectable={selectable} />;
          case 'list':
            return <List key={i} items={b.items} selectable={selectable} />;
          case 'quote':
            return (
              <View key={i} style={{ borderLeftWidth: 3, borderLeftColor: pal.line, paddingLeft: 10, gap: 6 }}>
                <Blocks blocks={b.blocks} selectable={selectable} justify={justify} />
              </View>
            );
          case 'rule':
            return <View key={i} style={{ height: 1, backgroundColor: pal.line, marginVertical: 4 }} />;
          case 'heading':
            return <Paragraph key={i} text={b.text} heading={b.level} selectable={selectable} />;
          default:
            return <Paragraph key={i} text={b.text} selectable={selectable} justify={justify} />;
        }
      })}
    </>
  );
}

/**
 * `selectable`: se puede mantener pulsado para seleccionar y copiar parte de cada párrafo (el Taller lo usa).
 * `justify`: justifica los párrafos de prosa (no títulos, listas, tablas ni código); solo para lectura larga y nunca en
 * Android 14 o anterior (theme/justify.ts). Por defecto, todo a la izquierda.
 */
export function Markdown({ text, selectable, justify }: { text: string; selectable?: boolean; justify?: boolean }) {
  return (
    <View style={{ gap: 6 }}>
      <Blocks blocks={parseBlocks(text)} selectable={selectable} justify={justify} />
    </View>
  );
}
