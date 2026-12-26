import { linuxState, terminalPaste } from '@pyrohorns/llama/src/terminal';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useToast } from 'heroui-native';
import { memo, useState } from 'react';
import { Image, Linking, Pressable, Text, View } from 'react-native';
import { isArtifact, saveArtifact } from '@/lib/artifacts';
import { log } from '@/lib/log';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';
import { Icon } from './icons';
import { ImageViewer } from './image-viewer';
import { parseBlocks, parseInline, type Inline } from './markdown-parse';
import { T } from './text';

export const openUrl = (url: string) => {
  Linking.openURL(url).catch((e: unknown) => log.warn('link.open_failed', { error: String(e).slice(0, 80) }));
};

/** Imagen remota: no se descarga hasta que la tocas (S10-B). */
function RemoteImage({ alt, url }: { alt: string; url: string }) {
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
const Paragraph = memo(function Paragraph({ text, heading, selectable }: { text: string; heading?: number; selectable?: boolean }) {
  const pal = usePalette();
  const parts = parseInline(text);
  const images = parts.filter((p): p is Extract<Inline, { kind: 'image' }> => p.kind === 'image');
  return (
    <View style={{ gap: 8 }}>
      <T
        {...(heading ? { weight: 'bold' as const, size: heading <= 2 ? 18 : 16, accessibilityRole: 'header' as const } : {})}
        {...(selectable ? { selectable: true } : {})}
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
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <T size={11} weight="mono" style={{ color: pal.termDim }}>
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
      <T weight="mono" size={13} leading={1.46} style={{ color: pal.termFg }} selectable>
        {text}
      </T>
    </View>
  );
});

const Table = memo(function Table({ rows }: { rows: string[][] }) {
  const pal = usePalette();
  return (
    <View style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 12, overflow: 'hidden' }}>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row', borderTopWidth: r ? 1 : 0, borderColor: pal.line, backgroundColor: r ? 'transparent' : pal.surface2 }}>
          {row.map((cell, c) => (
            <View key={c} style={{ flex: 1, padding: 8, borderLeftWidth: c ? 1 : 0, borderColor: pal.line }}>
              <Paragraph text={cell} />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
});

/** `selectable`: se puede mantener pulsado para seleccionar y copiar parte de cada párrafo (el Taller lo usa). */
export function Markdown({ text, selectable }: { text: string; selectable?: boolean }) {
  return (
    <View style={{ gap: 6 }}>
      {parseBlocks(text).map((b, i) =>
        b.kind === 'code' ? (
          <CodeBlock key={i} lang={b.lang} text={b.text} />
        ) : b.kind === 'table' ? (
          <Table key={i} rows={b.rows} />
        ) : (
          <Paragraph key={i} text={b.text} {...(selectable ? { selectable: true } : {})} {...(b.kind === 'heading' ? { heading: b.level } : {})} />
        ),
      )}
    </View>
  );
}
