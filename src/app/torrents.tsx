import { router, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { Directory, File } from 'expo-file-system';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { linuxState } from '@pyrohorns/llama/src/terminal';
import { Card, TextField } from '@/components/finanzas/ui';
import { NavegadorTorrents } from '@/components/torrents/navegador';
import { Glass } from '@/components/glass';
import { Collapsible } from '@/components/list';
import { AnilloMeta } from '@/components/meta-viva';
import { Chip, Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { runJob } from '@/lib/linux-job';
import { pickDocuments } from '@/lib/pick';
import { downloadCommand, downloadedFiles, failureReason, findInPage, phoneUri, fromIncoming, isMagnet, isTorrentUrl, magnetName, nextToDownload, parseProgress, type Source } from '@/lib/torrents';
import { mimeOfUrl } from '@/lib/stream';
import { useCast } from '@/store/cast';
import { useTorrents } from '@/store/torrents';

const MAX_PAGES = 15;

/** Torrents: magnets, archivos .torrent y los de una página web; se bajan con aria2 dentro del Linux de la app a `/workspace/descargas`. */
export default function Torrents() {
  const { enlace } = useLocalSearchParams<{ enlace?: string }>();
  const { items, add, patch, remove, clearDone } = useTorrents();
  const [text, setText] = useState('');
  const [page, setPage] = useState('');
  const [scan, setScan] = useState<{ busy: boolean; note: string; found: Source[] }>({ busy: false, note: '', found: [] });
  const cancel = useRef<(() => void) | null>(null);
  const running = useRef(false);

  /** Copia un .torrent a la carpeta de Linux de la app y lo agrega. */
  const addLocal = async (files: { uri: string; name: string }[]) => {
    const workspace = linuxState('debian').workspace;
    if (!workspace) return Alert.alert('Torrents', 'Primero hay que instalar el Linux (menú → Terminal → Debian).');
    const dir = new Directory(`file://${workspace}/descargas/torrents`);
    dir.create({ idempotent: true, intermediates: true });
    const sources: Source[] = [];
    for (const d of files) {
      const safe = `${Date.now()}-${d.name.replace(/[^\w.\-]+/g, '_')}`;
      await new File(d.uri.startsWith('/') ? `file://${d.uri}` : d.uri).copy(new File(dir, safe));
      sources.push({ uri: `/workspace/descargas/torrents/${safe}`, name: d.name.replace(/\.torrent$/i, '') });
    }
    add(sources);
  };

  const addText = (raw: string) => {
    if (raw.startsWith('/')) return void addLocal([{ uri: raw, name: raw.split('/').pop() ?? 'archivo.torrent' }]);
    const lines = raw.split(/\s+/).filter(Boolean);
    const sources = lines.map((l) => fromIncoming(l)).filter((s): s is Source => !!s);
    if (!sources.length) return Alert.alert('Torrents', 'Pega un enlace magnet o una dirección https que termine en .torrent.');
    const n = add(sources);
    if (!n) Alert.alert('Torrents', 'Ya estaban en la lista.');
    setText('');
  };

  useEffect(() => {
    // Lo que llega de otra app no se baja solo: se muestra y lo confirmas tú (como las notas compartidas, S11).
    if (enlace)
      Alert.alert('Llegó de otra app', `${enlace.startsWith('/') ? 'Un archivo .torrent' : enlace.slice(0, 160)}\n\n¿Agregarlo a la lista de descargas? Usa solo material que tengas derecho a bajar.`, [
        { text: 'Descartar', style: 'cancel' },
        { text: 'Agregar', onPress: () => addText(enlace) },
      ]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enlace]);

  // Al desmontar, cancelar si hay algo bajando para no perder la referencia.
  useEffect(() => () => { cancel.current?.(); }, []);

  // Uno a la vez: al terminar uno empieza el siguiente.
  const next = nextToDownload(items);
  useEffect(() => {
    if (!next || running.current) return;
    running.current = true;
    patch(next.id, { state: 'bajando', info: 'Preparando (la primera vez instala aria2)…' });
    void runJob(
      downloadCommand(next),
      true,
      'Descargando torrent…',
      (line) => {
        const p = parseProgress(line);
        if (p) patch(next.id, { percent: p.percent, info: `${p.done} de ${p.total} · ${p.speed}/s · ${p.eta}` });
      },
      (c) => {
        cancel.current = c;
      },
    )
      .then((r) => patch(next.id, r.code === 0 ? { state: 'listo', percent: 100, info: 'En la carpeta Descargas del teléfono', files: downloadedFiles(r.output.split('\n')) } : r.code === 130 ? { state: 'error', error: 'Detenido.' } : { state: 'error', error: failureReason(r.output) }))
      .catch((e: unknown) => patch(next.id, { state: 'error', error: String(e) }))
      .finally(() => {
        running.current = false;
        cancel.current = null;
      });
  }, [next, patch]);

  /** Los videos bajados pasan a la cola de Transmitir (y, con `go`, se abre esa pantalla). */
  const toCast = (files: string[], go = false) => {
    useCast.getState().add(
      files.map((f, n) => ({ id: `torrent-${Date.now()}-${n}`, name: f.split('/').pop()!.replace(/\.[^.]+$/, ''), uri: phoneUri(f), mime: mimeOfUrl(f) ?? 'video/*' })),
    );
    if (go) router.push('/transmitir');
    else Alert.alert('Torrents', `Agregué ${files.length} a la lista de Transmitir.`);
  };

  const pickFiles = async () => {
    const docs = await pickDocuments({ multiple: true, types: ['application/x-bittorrent', '*/*'], copy: false });
    const torrents = docs.filter((d) => /\.torrent$/i.test(d.name));
    if (!torrents.length) return docs.length ? Alert.alert('Torrents', 'Elige archivos que terminen en .torrent.') : undefined;
    await addLocal(torrents);
  };

  const search = async () => {
    let start: URL;
    try {
      start = new URL(page.trim().includes('://') ? page.trim() : `https://${page.trim()}`);
    } catch {
      return Alert.alert('Torrents', 'Esa dirección no es válida.');
    }
    if (start.protocol !== 'https:') return Alert.alert('Torrents', 'Solo páginas https.');
    setScan({ busy: true, note: 'Buscando…', found: [] });
    const seen = new Set<string>([start.toString()]);
    const queue = [start.toString()];
    const found = new Map<string, Source>();
    let visited = 0;
    let level = 0;
    try {
      while (queue.length && visited < MAX_PAGES) {
        const url = queue.shift()!;
        visited++;
        setScan({ busy: true, note: `Página ${visited} de hasta ${MAX_PAGES}…`, found: [...found.values()] });
        try {
          const html = await (await fetch(url)).text();
          const r = findInPage(html, url);
          for (const s of [...r.torrents, ...r.magnets]) found.set(s.uri, s);
          // Solo una vuelta de subpáginas desde la primera (los cursos suelen listar sus semanas ahí).
          if (level === 0) for (const p of r.pages) if (!seen.has(p)) (seen.add(p), queue.push(p));
        } catch {
          // una página que no abre no corta la búsqueda
        }
        level = 1;
      }
      setScan({ busy: false, note: found.size ? `Encontré ${found.size}.` : 'No encontré torrents ni magnets. Si la página pide iniciar sesión, ábrela en el navegador de la app y copia los enlaces.', found: [...found.values()] });
    } catch (e) {
      setScan({ busy: false, note: String(e), found: [] });
    }
  };

  const [panel, setPanel] = useState<'pagina' | 'sesion' | null>(null);
  const [ayuda, setAyuda] = useState(false);
  const bajando = items.find((i) => i.state === 'bajando');
  const lista = items.filter((i) => i !== bajando);

  return (
    <Screen>
      <BackHeader title="Torrents" subtitle="aria2 · solo material que tengas derecho a bajar" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {/* P097: manda lo que se está bajando; agregar y buscar quedan a mano. */}
        {bajando ? (
          <Glass raised fire style={{ borderRadius: 26, padding: 16, gap: 10 }}>
            <T size={11} weight="bold" tone="muted" style={{ letterSpacing: 1.4 }}>{`DESCARGANDO · ${items.filter((i) => i.state === 'bajando').length}`}</T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <AnilloMeta percent={bajando.percent ?? 0} size={62} stroke={7} label={`${bajando.percent ?? 0}%`} />
              <View style={{ flex: 1 }}>
                <T size={14} weight="bold" numberOfLines={2} maxScale={1.3}>{bajando.name || magnetName(bajando.uri)}</T>
                <T size={11} tone="muted" maxScale={1.3}>{bajando.info}</T>
              </View>
            </View>
            <View style={{ flexDirection: 'row' }}>
              <Chip label="Detener" soft onPress={() => cancel.current?.()} />
            </View>
          </Glass>
        ) : null}
        <Glass raised style={{ borderRadius: 22, padding: 12, gap: 10 }}>
          <TextField value={text} onChange={setText} placeholder="magnet:?xt=… o https://…/archivo.torrent" multiline />
          <View style={{ flexDirection: 'row' }}>
            <Pill primary label="Agregar" onPress={() => addText(text)} />
          </View>
        </Glass>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
          <Chip label="📋 Pegar" soft onPress={() => void Clipboard.getStringAsync().then((t) => (isMagnet(t) || isTorrentUrl(t) ? addText(t) : setText(t)))} />
          <Chip label="📁 Elegir .torrent" soft onPress={() => void pickFiles()} />
          <Chip label="🔎 Buscar en una página" soft={panel !== 'pagina'} onPress={() => setPanel(panel === 'pagina' ? null : 'pagina')} />
          <Chip label="🔑 Con mi sesión" soft={panel !== 'sesion'} onPress={() => setPanel(panel === 'sesion' ? null : 'sesion')} />
        </ScrollView>

        {panel === 'pagina' ? (
          <Card title="Buscar en una página abierta al público">
            <TextField value={page} onChange={setPage} placeholder="https://campus.tu-instituto.cl/curso" />
            <Chip label={scan.busy ? 'Buscando…' : 'Buscar torrents'} onPress={() => (scan.busy ? undefined : void search())} />
            {scan.note ? <T size={12} tone="muted">{scan.note}</T> : null}
            {scan.found.length ? (
              <>
                {scan.found.slice(0, 40).map((s) => (
                  <T key={s.uri} size={13}>{`• ${s.name}${s.uri.startsWith('magnet') ? ' (magnet)' : ''}`}</T>
                ))}
                <Chip label={`Agregar los ${scan.found.length}`} onPress={() => Alert.alert('Torrents', `Se agregaron ${add(scan.found)}.`)} />
              </>
            ) : null}
          </Card>
        ) : null}

        {panel === 'sesion' ? (
          <Card title="Buscar con mi sesión (campus, aula virtual)">
            <NavegadorTorrents />
          </Card>
        ) : null}

        <T size={11} weight="bold" tone="muted" style={{ letterSpacing: 1.4 }}>{`LISTA · ${items.length}`}</T>
        {items.length === 0 ? <T tone="muted" size={13}>Todavía no hay nada. Se bajan de a uno a la carpeta Descargas del teléfono (necesita «Todo el almacenamiento»).</T> : null}
        {lista.map((i) => (
          <Glass key={i.id} style={{ borderRadius: 16, padding: 10, gap: 4 }}>
            <T weight="semibold" size={14} numberOfLines={2}>{i.name || magnetName(i.uri)}</T>
            <T size={12} tone="muted">
              {i.state === 'espera' ? '○ En espera' : i.state === 'listo' ? `● Listo · ${i.info}` : `⚠️ ${i.error ?? ''}`}
            </T>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {i.files?.length ? <Chip label={`A la lista de reproducción (${i.files.length})`} onPress={() => toCast(i.files ?? [])} /> : null}
              {i.files?.length ? <Chip label="Transmitir" soft onPress={() => toCast(i.files ?? [], true)} /> : null}
              {i.state === 'error' ? <Chip label="Reintentar" soft onPress={() => patch(i.id, { state: 'espera', error: '' })} /> : null}
              <Chip label="Quitar" soft onPress={() => remove(i.id)} />
            </View>
          </Glass>
        ))}
        {items.some((i) => i.state === 'listo') ? <View style={{ flexDirection: 'row' }}><Chip label="Quitar los listos" soft onPress={clearDone} /></View> : null}
        <Collapsible title="ℹ Cómo se abren desde otras apps" open={ayuda} onToggle={() => setAyuda(!ayuda)}>
          <View style={{ padding: 12 }}>
            <T size={12} tone="muted">También se abren desde otras apps: tocar un enlace magnet o un archivo .torrent te ofrece PyroHorns. Usa solo material que tengas derecho a bajar.</T>
          </View>
        </Collapsible>
      </ScrollView>
    </Screen>
  );
}
