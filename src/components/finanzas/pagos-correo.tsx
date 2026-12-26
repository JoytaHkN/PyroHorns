/**
 * La lupa de «Pagos del mes», fase 2: el correo original con su formato y sus adjuntos. Se baja del buzón al abrirlo (no se guarda
 * nada más en el teléfono); las imágenes de internet solo se cargan si las pides y los adjuntos se abren desde la caché, que se vacía al salir.
 */
import { bankMailFetch, viewFile } from '@pyrohorns/llama/src/mail';
import { Directory, File, Paths } from 'expo-file-system';
import { useEffect, useMemo, useState, type ComponentType } from 'react';
import { ActivityIndicator, Linking, Platform, ScrollView, View } from 'react-native';
import { WebView as NativeWebView } from 'react-native-webview';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Chip, Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { readMailbox } from '@/lib/bank-sync';
import { diag } from '@/lib/diag-log';
import { errorSummary } from '@/lib/log';
import { hasRemoteImages, mailHtml, parseMessage, partBinary, partSize, type MimePart, type ParsedMessage } from '@/lib/mime';
import { plainPath } from '@/lib/model-files';
import type { Evidence } from '@/lib/pagos';
import { usePalette } from '@/theme/use-palette';

const WebView = NativeWebView as unknown as ComponentType<Record<string, unknown>>;
const CACHE = 'correo-adjuntos';

const kb = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`);
const safeName = (name: string, n: number) => `${n}-${(name || 'adjunto').replace(/[^\w.\-áéíóúñÁÉÍÓÚÑ ]+/g, '_').slice(0, 80)}`;
const bytesOf = (p: MimePart) => Uint8Array.from(partBinary(p), (c) => c.charCodeAt(0));

type Load = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ok'; mail: ParsedMessage };

async function fetchMail(evidence: Evidence): Promise<ParsedMessage> {
  const box = await readMailbox();
  if (!box) throw new Error('No hay un correo conectado. Conéctalo en Finanzas → Más → Que entren solos.');
  if (evidence.mailbox && evidence.mailbox.toLowerCase() !== box.user.toLowerCase()) throw new Error(`Este correo llegó a ${evidence.mailbox} y ahora está conectado ${box.user}.`);
  const got = await bankMailFetch(box.host, box.user, box.password, evidence.messageId ?? '', evidence.uid ?? 0);
  return parseMessage(got.raw);
}

export function MailView({ evidence, onDone }: { evidence: Evidence; onDone: () => void }) {
  const pal = usePalette();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [images, setImages] = useState(false);
  const [textOnly, setTextOnly] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoad({ status: 'loading' });
    fetchMail(evidence).then(
      (mail) => alive && setLoad({ status: 'ok', mail }),
      (e: unknown) => {
        diag('pagos', 'correo_fallo', { error: errorSummary(e) });
        if (alive) setLoad({ status: 'error', message: e instanceof Error ? e.message : errorSummary(e) });
      },
    );
    return () => {
      alive = false;
    };
  }, [evidence, attempt]);
  // Los adjuntos abiertos quedan en la caché solo mientras se mira el correo.
  useEffect(
    () => () => {
      try {
        const dir = new Directory(Paths.cache, CACHE);
        if (dir.exists) dir.delete();
      } catch {
        // Se limpia la próxima vez.
      }
    },
    [],
  );

  const mail = load.status === 'ok' ? load.mail : null;
  const html = useMemo(() => (mail ? mailHtml(mail, images) : ''), [mail, images]);
  const remote = useMemo(() => !!mail && hasRemoteImages(mail.html), [mail]);

  const open = async (p: MimePart, n: number) => {
    try {
      const dir = new Directory(Paths.cache, CACHE);
      dir.create({ idempotent: true, intermediates: true });
      const file = new File(dir, safeName(p.filename, n));
      await file.write(bytesOf(p));
      await viewFile(plainPath(file.uri), p.type || 'application/octet-stream');
    } catch (e) {
      Alert.alert('No se pudo abrir', e instanceof Error ? e.message : errorSummary(e));
    }
  };
  const save = async (p: MimePart, n: number) => {
    try {
      const folder = await Directory.pickDirectoryAsync();
      await folder.createFile(safeName(p.filename, n).replace(/^\d+-/, ''), p.type || 'application/octet-stream').write(bytesOf(p));
      Alert.alert('Copia guardada', `«${p.filename || 'adjunto'}» quedó en la carpeta que elegiste.`);
    } catch (e) {
      // Cerrar el selector sin elegir no es un error.
      if (!/cancel/i.test(String(e))) Alert.alert('No se pudo guardar', e instanceof Error ? e.message : errorSummary(e));
    }
  };

  return (
    <Screen>
      <BackHeader title={evidence.subject || 'Correo'} subtitle={evidence.from || evidence.mailbox || ''} />
      <View style={{ flex: 1, padding: 12, gap: 8 }}>
        {load.status === 'loading' ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 }}>
            <ActivityIndicator color={pal.ink} />
            <T size={13} tone="muted">Abriendo el correo…</T>
          </View>
        ) : null}
        {load.status === 'error' ? (
          <Glass raised style={{ borderRadius: 20, padding: 14, gap: 10 }}>
            <T weight="semibold">No pude abrir el correo</T>
            <T size={13}>{load.message}</T>
            <T size={12} tone="muted">Lo que se guardó al sincronizar sigue en la lupa.</T>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pill small label="Reintentar" onPress={() => setAttempt((n) => n + 1)} />
              <Pill small label="Volver" onPress={onDone} />
            </View>
          </Glass>
        ) : null}
        {mail ? (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <Chip label={textOnly ? 'Ver con formato' : 'Ver solo texto'} soft onPress={() => setTextOnly(!textOnly)} />
              {remote && !textOnly ? <Chip label={images ? '✓ Imágenes de internet' : 'Cargar imágenes de internet'} soft={!images} onPress={() => setImages(!images)} /> : null}
            </View>
            {remote && !images && !textOnly ? <T size={11} tone="muted">Las imágenes de internet no se cargaron: al cargarlas, el remitente puede saber que abriste el correo.</T> : null}
            <View style={{ flex: 1, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: pal.line }}>
              {textOnly || Platform.OS === 'web' ? (
                <ScrollView contentContainerStyle={{ padding: 12 }}>
                  <T size={13} selectable>{mail.text || '(sin texto)'}</T>
                </ScrollView>
              ) : (
                <WebView
                  source={{ html }}
                  originWhitelist={['*']}
                  javaScriptEnabled={false}
                  domStorageEnabled={false}
                  allowFileAccess={false}
                  setSupportMultipleWindows={false}
                  style={{ flex: 1 }}
                  // Los enlaces del correo se abren en el navegador (como en el chat); nada se carga dentro de la lupa.
                  onShouldStartLoadWithRequest={(r: { url: string }) => {
                    if (r.url === 'about:blank' || r.url.startsWith('data:')) return true;
                    if (/^https?:/i.test(r.url)) void Linking.openURL(r.url);
                    return false;
                  }}
                />
              )}
            </View>
            {mail.attachments.length ? (
              <View style={{ maxHeight: 220 }}>
                <ScrollView contentContainerStyle={{ gap: 6 }}>
                  <T size={12} tone="muted">{mail.partial ? 'Adjuntos (el correo llegó cortado: el último puede estar incompleto)' : 'Adjuntos'}</T>
                  {mail.attachments.map((p, n) => (
                    <Glass key={`${n}-${p.filename}`} style={{ borderRadius: 14, padding: 10, gap: 6 }}>
                      <T size={13} weight="semibold" numberOfLines={2}>{`📎 ${p.filename || p.type}`}</T>
                      <T size={11} tone="muted">{`${p.type} · ${kb(partSize(p))}`}</T>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <Pill small label="Abrir" onPress={() => void open(p, n)} />
                        <Pill small label="Guardar copia" onPress={() => void save(p, n)} />
                      </View>
                    </Glass>
                  ))}
                </ScrollView>
              </View>
            ) : null}
          </>
        ) : null}
      </View>
    </Screen>
  );
}
