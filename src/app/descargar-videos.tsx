/**
 * P118, etapa 1: «Descargar videos». Pegar (o recibir de lo compartido) un enlace, ver miniatura, título, autor y duración, elegir
 * Mejor · 1080p · 720p · 480p · Solo audio, y bajarlo en segundo plano a la galería con yt-dlp (Debian de la app). Historial con
 * Abrir, Compartir y Transcribir. Si el sitio pide sesión, se entra una vez en el navegador de la app y se guarda cifrada (B1).
 * P044: en cada descarga se elige el formato (calidad, MP4 u original, subtítulos, formato del audio) y dónde guardarla (una carpeta
 * de la galería o una del teléfono); queda marcado lo de la última vez y las rutas se guardan para la próxima.
 */
import { openMedia, shareMedia } from '@pyrohorns/llama';
import { router, useLocalSearchParams } from 'expo-router';
import { Directory } from 'expo-file-system';
import { useEffect, useRef, useState, type ComponentType } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { WebView as NativeWebView } from 'react-native-webview';
import { Alert } from '@/components/dialog';
import { ActionButton, ErrorNote, IconAction, InfoNote, MediaCard, MediaThumb, MetaChip, RouteRow, StatusBadge, type Tone } from '@/components/media-card';
import { Glass } from '@/components/glass';
import { ProgressBar } from '@/components/list';
import { AnilloMeta } from '@/components/meta-viva';
import { Chip, GlassInput, Pill, SectionRow } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { errorSummary } from '@/lib/log';
import {
  CONTENEDORES,
  FORMATOS_AUDIO,
  carpetaSegura,
  destinoTexto,
  firstUrl,
  formatoTexto,
  nombreDeCarpeta,
  formatDuration,
  isActive,
  loginUrl,
  qualitiesFor,
  qualityLabel,
  resumenError,
  siteOf,
  type Alcance,
  type Descarga,
  type Destino,
  type Formato,
  type SavedFile,
  type VideoInfo,
} from '@/lib/videos-descarga';
import { forgetSession, hasSession, readInfo, saveSession, startDownload, stopDownload } from '@/lib/videos-motor';
import { useIncoming } from '@/store/incoming';
import { useVideos } from '@/store/videos';
import { useVideosPrefs } from '@/store/videos-prefs';
import { usePalette } from '@/theme/use-palette';

const WebView = NativeWebView as unknown as ComponentType<Record<string, unknown>>;
const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';

const STATUS: Record<Descarga['status'], string> = {
  preparando: 'Preparando',
  leyendo: 'Leyendo',
  bajando: 'Bajando',
  guardando: 'Guardando',
  listo: 'En la galería',
  parcial: 'Una parte',
  error: 'No se pudo',
  detenido: 'Detenido',
};

function fileActions(f: SavedFile) {
  const fail = (e: unknown) => Alert.alert('No se pudo', errorSummary(e));
  return {
    open: () => {
      try {
        openMedia(f.uri, f.mime);
      } catch (e) {
        fail(e);
      }
    },
    share: () => {
      try {
        shareMedia(f.uri, f.mime);
      } catch (e) {
        fail(e);
      }
    },
    transcribe: () => router.push({ pathname: '/transcribir', params: { uri: f.uri, t: String(Date.now()) } }),
  };
}

export default function DescargarVideos() {
  const pal = usePalette();
  const params = useLocalSearchParams<{ url?: string; t?: string }>();
  const [input, setInput] = useState(params.url ?? '');
  const [busy, setBusy] = useState<string | null>(null);
  const [info, setInfo] = useState<VideoInfo | null>(null);
  const prefs = useVideosPrefs();
  const [formato, setFormato] = useState<Formato>(prefs.ultimo);
  const [destinoId, setDestinoId] = useState(prefs.ultimoDestino);
  const [nuevaCarpeta, setNuevaCarpeta] = useState<string | null>(null);
  const cambiar = (c: Partial<Formato>) => setFormato((f) => ({ ...f, ...c }));
  const destino: Destino = prefs.destinos.find((d) => d.id === destinoId) ?? prefs.destinos[0]!;
  const [scope, setScope] = useState<Alcance | null>(null);
  const [problem, setProblem] = useState<{ error: string; login: boolean; site: string | null } | null>(null);
  const [browser, setBrowser] = useState<string | null>(null);
  const [session, setSession] = useState(false);
  const items = useVideos((s) => s.items);
  const load = useVideos((s) => s.load);
  const remove = useVideos((s) => s.remove);
  const reading = useRef(0);

  useEffect(() => {
    void load();
  }, [load]);

  const site = siteOf(firstUrl(input) ?? '');
  useEffect(() => {
    let live = true;
    if (site) void hasSession(site).then((v) => live && setSession(v));
    else setSession(false);
    return () => {
      live = false;
    };
  }, [site, browser]);

  const look = async (text = input) => {
    const url = firstUrl(text);
    if (!url) return Alert.alert('Enlace no válido', 'Pega la dirección del video (empieza por https://).');
    const mine = ++reading.current;
    setInfo(null);
    setProblem(null);
    setScope(null);
    // Se parte de lo de la última vez (P044); si este video no llega a esa calidad, se elige «Mejor» al verlo.
    setFormato(useVideosPrefs.getState().ultimo);
    setDestinoId(useVideosPrefs.getState().ultimoDestino);
    setBusy('Preparando…');
    const r = await readInfo(url, (s) => mine === reading.current && setBusy(s));
    if (mine !== reading.current) return;
    setBusy(null);
    if (r.ok) {
      setInfo(r.info);
      const caben = qualitiesFor(r.info);
      setFormato((f) => (caben.includes(f.calidad) ? f : { ...f, calidad: 'mejor' }));
    }
    else setProblem({ error: r.error, login: r.login, site: r.site });
  };

  // Llega desde lo compartido («Descargar video» en la nota): se mira solo, sin tocar nada.
  useEffect(() => {
    if (params.url) {
      setInput(params.url);
      void look(params.url);
    }
  }, [params.url, params.t]); // eslint-disable-line react-hooks/exhaustive-deps

  const download = () => {
    if (!info) return;
    if (info.kind === 'playlist' && info.count > 1 && !scope) return Alert.alert('Es una lista', `Trae ${info.count} elementos: elige «Todo» o «Solo el primero».`);
    startDownload(info, formato, info.kind === 'playlist' ? (scope ?? 'primero') : 'primero', destino);
    prefs.recordar(formato, destino.id);
    setInfo(null);
    setScope(null);
    Alert.notice('Bajando en segundo plano', 'Puedes salir de aquí: el avance sigue abajo y en Transferencias.');
  };

  const elegirCarpeta = async () => {
    try {
      const dir = await Directory.pickDirectoryAsync();
      const d: Destino = { id: `c:${dir.uri}`, nombre: nombreDeCarpeta(dir.uri), tipo: 'carpeta', uri: dir.uri };
      prefs.agregarDestino(d);
      setDestinoId(d.id);
      Alert.notice('Ruta guardada', `«${d.nombre}» queda en tus rutas de descarga.`);
    } catch (e) {
      if (!/cancel/i.test(errorSummary(e))) Alert.alert('No se pudo elegir la carpeta', errorSummary(e));
    }
  };

  const crearCarpetaGaleria = () => {
    const nombre = carpetaSegura(nuevaCarpeta ?? '');
    const d: Destino = { id: `g:${nombre.toLowerCase()}`, nombre, tipo: 'galeria', carpeta: nombre };
    if (nombre === 'PyroHorns') setDestinoId('galeria');
    else {
      prefs.agregarDestino(d);
      setDestinoId(d.id);
    }
    setNuevaCarpeta(null);
  };

  const saveLogin = async (s: string) => {
    try {
      const n = await saveSession(s);
      if (!n) return Alert.alert('Sin sesión', `El navegador no tiene cookies de ${s}. Entra a tu cuenta y vuelve a tocar «Listo».`);
      setBrowser(null);
      setSession(true);
      Alert.notice('Sesión guardada', `${s}: se usará en las próximas descargas.`);
      if (firstUrl(input)) void look();
    } catch (e) {
      Alert.alert('No se pudo guardar la sesión', errorSummary(e));
    }
  };

  // P097 (capa 5): aviso al terminar una descarga que se vio en curso (no al abrir la pantalla con las ya hechas).
  const estados = useRef<Map<string, string>>(new Map());
  useEffect(() => {
    for (const d of items) {
      const antes = estados.current.get(d.id);
      if (antes && antes !== 'listo' && d.status === 'listo') Alert.notice('Descarga lista', d.title);
      estados.current.set(d.id, d.status);
    }
  }, [items]);

  if (browser) {
    const s = browser;
    return (
      <Screen>
        <BackHeader title={`Entrar en ${s}`} subtitle="Inicia sesión y toca «Listo»" />
        <View style={{ flex: 1 }}>
          <WebView
            source={{ uri: loginUrl(s) }}
            originWhitelist={['https://*']}
            style={{ flex: 1 }}
            javaScriptEnabled
            domStorageEnabled
            thirdPartyCookiesEnabled
            sharedCookiesEnabled
            setSupportMultipleWindows={false}
            userAgent={UA}
          />
        </View>
        <View style={{ padding: 10, gap: 6 }}>
          <T size={12} tone="muted">La sesión se guarda cifrada en el teléfono y solo se usa para bajar de {s}. Puedes olvidarla cuando quieras.</T>
          <Pill primary label="Listo, ya entré: guardar la sesión" icon="check" onPress={() => void saveLogin(s)} />
          <Pill small label="Cancelar" onPress={() => setBrowser(null)} />
        </View>
      </Screen>
    );
  }

  const active = items.filter(isActive);
  const done = items.filter((d) => !isActive(d));
  const options = info ? qualitiesFor(info) : [];

  return (
    <Screen keyboard>
      <BackHeader title="Descargar videos" subtitle="De casi cualquier sitio, a la galería o a la carpeta que elijas" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        <GlassInput
          value={input}
          onChangeText={setInput}
          placeholder="https://… (YouTube, Instagram, TikTok, X, Facebook…)"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          accessibilityLabel="Enlace del video"
          onSubmitEditing={() => void look()}
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Pill primary label={busy ? 'Leyendo…' : 'Ver el video'} icon="search" disabled={!!busy} onPress={() => void look()} />
          {site && session ? (
            <Pill
              small
              label={`Olvidar sesión de ${site}`}
              icon="lock"
              onPress={() =>
                Alert.alert('Olvidar la sesión', `Se borran las cookies guardadas de ${site} y las del navegador de la app.`, [
                  { text: 'Cancelar', style: 'cancel' },
                  { text: 'Olvidar', style: 'destructive', onPress: () => void forgetSession(site).then(() => setSession(false)) },
                ])
              }
            />
          ) : null}
        </View>
        {busy ? <T size={12} tone="muted">{busy}</T> : null}
        {site && session && !busy ? <T size={12} tone="muted">{`Con tu sesión de ${site}.`}</T> : null}

        {problem ? (
          <Glass raised style={{ borderRadius: 24, padding: 14, gap: 10 }}>
            <StatusBadge tone="error" label="No se pudo leer el video" />
            <ErrorNote summary={resumenError(problem.error).resumen} {...(resumenError(problem.error).detalle ? { detail: resumenError(problem.error).detalle! } : {})} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {problem.login && problem.site ? <ActionButton primary icon="lock" label={`Iniciar sesión en ${problem.site}`} onPress={() => setBrowser(problem.site)} /> : null}
              {firstUrl(input) ? <ActionButton icon="note" label="Guardar como nota" onPress={() => { useIncoming.getState().set(firstUrl(input) ?? input.trim()); router.push({ pathname: '/note', params: { incoming: 'share' } }); }} /> : null}
            </View>
          </Glass>
        ) : null}

        {info ? (
          <Glass raised style={{ borderRadius: 24, padding: 14, gap: 12 }}>
            {info.thumbnail ? <Image source={{ uri: info.thumbnail }} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 18, backgroundColor: pal.surface }} resizeMode="cover" accessibilityLabel="Miniatura" /> : null}
            <View style={{ gap: 2 }}>
              <T size={17} weight="semibold">{info.title}</T>
              <T size={12} tone="muted">
                {[info.uploader, formatDuration(info.duration), info.extractor, info.isLive ? 'en directo' : null].filter(Boolean).join(' · ')}
              </T>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 14, backgroundColor: pal.surface2, borderWidth: 1, borderColor: pal.line }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: pal.ink }} />
              <T size={12} tone="muted" style={{ flex: 1 }}>
                <T size={12} weight="semibold">Listo para bajar: </T>
                {`${formatoTexto(formato)} · ${destinoTexto(destino, formato.calidad === 'audio')}`}
              </T>
            </View>

            {info.kind === 'playlist' && info.count > 1 ? (
              <View style={{ gap: 8, padding: 12, borderRadius: 16, backgroundColor: pal.surface2, borderWidth: 1, borderColor: pal.line }}>
                <T size={13} weight="semibold">{`Lista o carrusel de ${info.count}`}</T>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <Chip label={`${scope === 'todo' ? '✓ ' : ''}Todo (${info.count})`} soft={scope !== 'todo'} onPress={() => setScope('todo')} />
                  <Chip label={`${scope === 'primero' ? '✓ ' : ''}Solo el primero`} soft={scope !== 'primero'} onPress={() => setScope('primero')} />
                </View>
              </View>
            ) : null}

            <View style={{ gap: 8, paddingTop: 4, borderTopWidth: 1, borderTopColor: pal.line }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                  <View style={{ width: 30, height: 30, borderRadius: 10, backgroundColor: pal.surface2, alignItems: 'center', justifyContent: 'center' }}><T size={14}>✦</T></View>
                  <View style={{ flex: 1 }}>
                    <T size={14} weight="semibold">Calidad</T>
                    <T size={11} tone="muted">El tamaño y la nitidez</T>
                  </View>
                </View>
                <T size={12} weight="semibold" tone="ink">{formato.calidad === 'audio' ? 'Audio' : (info.heights[0] && formato.calidad === 'mejor' ? `${info.heights[0]}p` : formato.calidad === 'mejor' ? 'Mejor' : `${formato.calidad}p`)}</T>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {options.map((q) => {
                  const on = formato.calidad === q;
                  const hint = q === 'audio' ? 'MP3' : q === 'mejor' ? (info.heights[0] ? `${info.heights[0]}p` : 'máx.') : q === '720' ? 'ligero' : q === '480' ? 'ahorra' : 'HD';
                  return (
                    <Pressable key={q} onPress={() => cambiar({ calidad: q })} accessibilityRole="button" accessibilityLabel={qualityLabel(q, info)} accessibilityState={{ selected: on }}
                      style={{ flexGrow: 1, flexBasis: 72, minWidth: 68, paddingVertical: 10, paddingHorizontal: 8, borderRadius: 14, alignItems: 'center', gap: 2, backgroundColor: on ? pal.raise : pal.surface2, borderWidth: 1, borderColor: on ? pal.ink : pal.line }}>
                      <T size={13} weight="semibold" tone={on ? 'ink' : 'muted'}>{q === 'audio' ? 'Audio' : q === 'mejor' ? 'Mejor' : `${q}p`}</T>
                      <T size={10} tone="muted">{hint}</T>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={{ gap: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: pal.line }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ width: 30, height: 30, borderRadius: 10, backgroundColor: pal.surface2, alignItems: 'center', justifyContent: 'center' }}><T size={14}>▣</T></View>
                <View style={{ flex: 1 }}>
                  <T size={14} weight="semibold">{formato.calidad === 'audio' ? 'Formato del audio' : 'Formato'}</T>
                  <T size={11} tone="muted">{formato.calidad === 'audio' ? 'Cómo se guarda el sonido' : 'Cómo se guarda el archivo'}</T>
                </View>
              </View>
              {formato.calidad === 'audio' ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {FORMATOS_AUDIO.map((a) => {
                    const on = formato.audio === a.id;
                    return (
                      <Pressable key={a.id} onPress={() => cambiar({ audio: a.id })} accessibilityRole="button" accessibilityLabel={a.label} accessibilityState={{ selected: on }}
                        style={{ flexGrow: 1, flexBasis: 90, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: on ? pal.raise : pal.surface2, borderWidth: 1, borderColor: on ? pal.ink : pal.line }}>
                        <T size={13} weight="semibold" tone={on ? 'ink' : 'muted'}>{`${on ? '✓ ' : ''}${a.label}`}</T>
                      </Pressable>
                    );
                  })}
                </View>
              ) : (
                <>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {CONTENEDORES.map((c) => {
                      const on = formato.contenedor === c.id;
                      return (
                        <Pressable key={c.id} onPress={() => cambiar({ contenedor: c.id })} accessibilityRole="button" accessibilityLabel={c.label} accessibilityState={{ selected: on }}
                          style={{ flexGrow: 1, flexBasis: 140, padding: 12, borderRadius: 14, gap: 4, backgroundColor: on ? pal.raise : pal.surface2, borderWidth: 1, borderColor: on ? pal.ink : pal.line }}>
                          <T size={13} weight="semibold" tone={on ? 'ink' : 'text'}>{`${on ? '✓ ' : ''}${c.id === 'mp4' ? 'MP4' : 'Original'}`}</T>
                          <T size={11} tone="muted">{c.hint}</T>
                        </Pressable>
                      );
                    })}
                  </View>
                  <Pressable onPress={() => cambiar({ subtitulos: !formato.subtitulos })} accessibilityRole="button" accessibilityLabel="Subtítulos en español o inglés" accessibilityState={{ selected: formato.subtitulos }}
                    style={{ alignSelf: 'flex-start', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, backgroundColor: formato.subtitulos ? pal.raise : 'transparent', borderWidth: 1, borderColor: formato.subtitulos ? pal.ink : pal.line }}>
                    <T size={12} weight="semibold" tone={formato.subtitulos ? 'ink' : 'muted'}>{`${formato.subtitulos ? '✓ ' : ''}Subtítulos (es/en)`}</T>
                  </Pressable>
                </>
              )}
            </View>

            <View style={{ gap: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: pal.line }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                  <View style={{ width: 30, height: 30, borderRadius: 10, backgroundColor: pal.surface2, alignItems: 'center', justifyContent: 'center' }}><T size={14}>📁</T></View>
                  <View style={{ flex: 1 }}>
                    <T size={14} weight="semibold">Guardar en</T>
                    <T size={11} tone="muted">Dónde quedará el archivo</T>
                  </View>
                </View>
                <T size={12} weight="semibold" tone="ink">{destino.tipo === 'galeria' ? 'Galería' : 'Carpeta'}</T>
              </View>
              <View style={{ gap: 8 }}>
                {prefs.destinos.map((d) => {
                  const on = destino.id === d.id;
                  return (
                    <Pressable key={d.id} onPress={() => setDestinoId(d.id)} accessibilityRole="button" accessibilityLabel={d.nombre} accessibilityState={{ selected: on }}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: on ? pal.raise : pal.surface2, borderWidth: 1, borderColor: on ? pal.ink : pal.line }}>
                      <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 1, borderColor: on ? pal.ink : pal.muted, backgroundColor: on ? pal.ink : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                        {on ? <T size={10} style={{ color: '#fff' }}>✓</T> : null}
                      </View>
                      <View style={{ flex: 1 }}>
                        <T size={13} weight="semibold" tone={on ? 'ink' : 'text'}>{d.tipo === 'galeria' ? `Películas / ${d.nombre}` : d.nombre}</T>
                        <T size={11} tone="muted">{d.tipo === 'galeria' ? 'Galería del teléfono' : 'Carpeta del teléfono'}</T>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingHorizontal: 2 }}>
                <Pressable onPress={() => setNuevaCarpeta('')} accessibilityRole="button" accessibilityLabel="Crear carpeta en la galería"><T size={12} tone="ink">＋ Carpeta en la galería</T></Pressable>
                <Pressable onPress={() => void elegirCarpeta()} accessibilityRole="button" accessibilityLabel="Elegir carpeta del teléfono"><T size={12} tone="ink">＋ Carpeta del teléfono</T></Pressable>
              </View>
              {nuevaCarpeta !== null ? (
                <View style={{ gap: 6 }}>
                  <GlassInput value={nuevaCarpeta} onChangeText={setNuevaCarpeta} placeholder="Nombre (p. ej., Cursos)" accessibilityLabel="Nombre de la carpeta en la galería" onSubmitEditing={crearCarpetaGaleria} />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Pill small primary label="Crear y usar" icon="check" onPress={crearCarpetaGaleria} />
                    <Pill small label="Cancelar" onPress={() => setNuevaCarpeta(null)} />
                  </View>
                </View>
              ) : null}
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: pal.line }}>
              <Pill primary label="Descargar" icon="down" onPress={download} />
              <Pill label="Guardar como nota" icon="note" onPress={() => { useIncoming.getState().set(info.url); router.push({ pathname: '/note', params: { incoming: 'share' } }); }} />
            </View>
          </Glass>
        ) : null}

        {active.length ? <SectionRow title="Bajando" /> : null}
        {active.map((d) => (
          <Glass key={d.id} style={{ borderRadius: 18, padding: 12, gap: 6 }}>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              {d.thumbnail ? <Image source={{ uri: d.thumbnail }} style={{ width: 64, height: 36, borderRadius: 6, backgroundColor: pal.surface }} /> : null}
              <View style={{ flex: 1 }}>
                <T size={14} weight="semibold" numberOfLines={2}>{d.title}</T>
                <T size={12} tone="muted">{`${STATUS[d.status]} · ${d.formato ? formatoTexto(d.formato) : qualityLabel(d.quality)}`}</T>
              </View>
              {d.percent !== null ? <AnilloMeta percent={d.percent} size={46} stroke={5} label={`${Math.round(d.percent)}%`} /> : null}
            </View>
            {d.percent !== null ? <ProgressBar value={d.percent / 100} /> : null}
            {d.detail ? <T size={12} tone="muted">{d.detail}</T> : null}
            <Pill small danger label="Detener" icon="stop" onPress={() => stopDownload(d.id)} />
          </Glass>
        ))}

        <SectionRow title="Historial" />
        {!done.length ? <InfoNote>Aquí quedan tus descargas (en este teléfono), con dónde se guardó cada una.</InfoNote> : null}
        {done.map((d) => {
          const fallo = d.error ? resumenError(d.error) : null;
          const primero = d.files[0];
          const tone: Tone = d.status === 'listo' ? 'ok' : d.status === 'error' ? 'error' : d.status === 'detenido' ? 'muted' : 'warn';
          return (
            <MediaCard
              key={d.id}
              thumb={<MediaThumb uri={d.thumbnail ?? null} play={d.status === 'listo'} fallback="image" />}
              title={d.title}
              badge={<StatusBadge tone={tone} label={d.status === 'listo' && d.destino ? 'Guardado' : STATUS[d.status]} />}
              meta={
                <>
                  <MetaChip icon="spark" label={d.formato ? formatoTexto(d.formato) : qualityLabel(d.quality)} />
                  <MetaChip icon="calendar" label={new Date(d.at).toLocaleDateString()} />
                </>
              }
              {...(d.destino ? { place: d.destino } : {})}
              footer={
                <>
                  {d.status !== 'listo' ? (
                    <ActionButton
                      primary
                      icon="refresh"
                      label="Reintentar"
                      onPress={() => {
                        setInput(d.url);
                        void look(d.url);
                      }}
                    />
                  ) : null}
                  {d.login && d.site ? <ActionButton icon="lock" label={`Iniciar sesión en ${d.site}`} onPress={() => setBrowser(d.site)} /> : null}
                  <View style={{ flex: 1 }} />
                  <IconAction icon="trash" label="Quitar del historial" danger onPress={() => remove(d.id)} />
                </>
              }
            >
              {fallo ? <ErrorNote summary={fallo.resumen} {...(fallo.detalle ? { detail: fallo.detalle } : {})} /> : null}
              {d.detail ? <T size={12} tone="muted">{d.detail}</T> : null}
              {d.files.map((f) => {
                const a = fileActions(f);
                return (
                  <View key={f.uri} style={{ gap: 8 }}>
                    {d.files.length > 1 ? <T size={12} numberOfLines={1}>{f.name}</T> : null}
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      <ActionButton primary={f === primero} icon="up" label="Abrir" onPress={a.open} />
                      <ActionButton icon="share" label="Compartir" onPress={a.share} />
                      <ActionButton icon="mic" label="Transcribir" onPress={a.transcribe} />
                    </View>
                  </View>
                );
              })}
            </MediaCard>
          );
        })}

        <SectionRow title="Rutas de descarga" />
        <Glass raised style={{ borderRadius: 24, paddingHorizontal: 14, paddingVertical: 6 }}>
          {prefs.destinos.map((d, i) => (
            <View key={d.id} style={i ? { borderTopWidth: 1, borderTopColor: pal.line } : undefined}>
              <RouteRow
                icon={d.tipo === 'galeria' ? 'image' : 'folder'}
                title={d.nombre}
                subtitle={destinoTexto(d)}
                {...(d.id === prefs.ultimoDestino ? { badge: 'La última usada' } : {})}
                action={d.id !== 'galeria' ? <IconAction icon="trash" label={`Quitar la ruta ${d.nombre}`} danger onPress={() => prefs.quitarDestino(d.id)} /> : undefined}
              />
            </View>
          ))}
        </Glass>
        <View style={{ flexDirection: 'row' }}>
          <ActionButton icon="plus" label="Carpeta del teléfono" onPress={() => void elegirCarpeta()} />
        </View>
        <InfoNote>Las rutas que creas al descargar quedan aquí para la próxima; la galería siempre está.</InfoNote>

        <InfoNote>Usa yt-dlp, que se instala solo la primera vez pero necesita el Linux (Debian) de la app: si aún no lo preparaste, hazlo antes en Explorar → Terminal. No salta DRM ni protecciones. Respeta los derechos de autor de lo que bajes.</InfoNote>
      </ScrollView>
    </Screen>
  );
}
