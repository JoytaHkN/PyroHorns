/** Escanear una página sin abrirla: se lee su HTML y se listan los videos, audios y listas que trae. Aparte del navegador. */
import * as Clipboard from 'expo-clipboard';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { TextField } from '@/components/finanzas/ui';
import { Chip } from '@/components/premium';
import { T } from '@/components/text';
import { embeddedPages, scanHtml, type Detected } from '@/lib/stream';
import { Hallazgos } from './hallazgos';
import { Spinner } from '@/components/spinner';

/** Lee una página (con tope de tamaño y de tiempo); null si no se pudo. */
async function read(url: string, signal: AbortSignal): Promise<string | null> {
  try {
    const res = await fetch(url, { signal, headers: { Accept: 'text/html,application/xhtml+xml' } });
    if (!res.ok) return null;
    return (await res.text()).slice(0, 4_000_000);
  } catch {
    return null;
  }
}

export function Escanear() {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [found, setFound] = useState<Detected[]>([]);
  const control = useRef<AbortController | null>(null);

  const scan = async () => {
    const raw = text.trim();
    if (!raw || busy) return;
    let start: URL;
    try {
      start = new URL(raw.includes('://') ? raw : `https://${raw}`);
    } catch {
      return setNote('Esa dirección no es válida.');
    }
    if (start.protocol !== 'https:') return setNote('Solo páginas https (las sin cifrar no se envían a la tele).');
    setBusy(true);
    setFound([]);
    setNote('Leyendo la página…');
    const ctl = new AbortController();
    control.current = ctl;
    const timer = setTimeout(() => ctl.abort(), 25_000);
    try {
      const html = await read(start.toString(), ctl.signal);
      if (html === null) return setNote('No pude abrir esa página (sin conexión, la bloquea o pide iniciar sesión).');
      const all = new Map<string, Detected>();
      for (const d of scanHtml(html, start.toString())) all.set(d.url, d);
      // Muchos reproductores van en una página incrustada: se leen hasta 4.
      const inner = embeddedPages(html, start.toString());
      for (const [i, page] of inner.entries()) {
        setNote(`Leyendo el reproductor incrustado ${i + 1} de ${inner.length}…`);
        const sub = await read(page, ctl.signal);
        if (sub) for (const d of scanHtml(sub, page)) if (!all.has(d.url)) all.set(d.url, d);
      }
      const list = [...all.values()];
      setFound(list);
      setNote(list.length ? `Encontré ${list.length}.` : 'No encontré videos ni audios en lo que la página entrega. Si los arma con JavaScript, entra por la pestaña Navegador y dale reproducir.');
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 10 }}>
      <T size={12} tone="muted">Lee la página sin abrirla y busca los enlaces a videos, audios y listas (.mp4, .m3u8, .mpd, .mp3…). No ejecuta la página: lo que arma con JavaScript o protege con clave no aparece; para eso usa el Navegador.</T>
      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <TextField value={text} onChange={setText} placeholder="https://…" />
        </View>
        <Chip label="Pegar" soft onPress={() => void Clipboard.getStringAsync().then(setText)} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Chip label={busy ? 'Escaneando…' : 'Escanear'} onPress={() => void scan()} />
        {busy ? (
          <>
            <Spinner />
            <Chip label="Detener" soft onPress={() => control.current?.abort()} />
          </>
        ) : null}
      </View>
      {note ? <T size={12} tone="muted">{note}</T> : null}
      {found.length ? <Hallazgos found={found} /> : null}
    </View>
  );
}
