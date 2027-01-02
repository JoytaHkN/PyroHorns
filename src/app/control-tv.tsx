/**
 * P127: «Control remoto de TV». Maneja un televisor Android / Google TV / Fire TV por adb sobre Wi-Fi: mando, apps, texto, enlaces,
 * captura y órdenes. Las órdenes las corre el Debian de la app (o el computador, en Linux); en Windows no hay ejecutor.
 */
import { hasAllFilesAccess } from '@pyrohorns/llama';
import { linuxRun } from '@pyrohorns/llama/src/terminal';
import * as Crypto from 'expo-crypto';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, TextInput, Vibration, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { SectionLabel } from '@/components/list';
import { Chip, Pill } from '@/components/premium';
import { TorrentTransmitir } from '@/components/transmitir/torrent';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import {
  APPS_CONOCIDAS,
  REPRODUCTORES_TV,
  abrirUrlTvScript,
  abrirVideoTvScript,
  escanearRedTvScript,
  leerEscaneoTv,
  nombreSugeridoTv,
  type Escaneo,
  appsTvScript,
  capturaTvScript,
  cerrarAppTvScript,
  conectarTvScript,
  crearEnvio,
  desconectarTvScript,
  emparejarTvScript,
  estadoConexionTv,
  infoTvScript,
  lanzarAppTvScript,
  leerAppsTv,
  leerInfoTv,
  nombreDeApp,
  normalizarDireccion,
  ordenLibreTvScript,
  prepararTvScript,
  reiniciarTvScript,
  teclaDe,
  teclaLargaScript,
  textoTvScript,
  volumenTvScript,
  CARPETA_CAPTURAS_TV,
  type AppTv,
  type InfoTv,
  type Tv,
} from '@/lib/control-tv';
import { runJob } from '@/lib/linux-job';
import { fileUri } from '@/lib/model-files';
import { leerUrlServidor, pararServidorScript, servirArchivoScript } from '@/lib/servir-archivo';
import { useSettings } from '@/store/settings';
import { useTvs } from '@/store/tvs';
import { useVerTorrent } from '@/store/ver-torrent';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';

type Vista = 'mando' | 'apps' | 'escribir' | 'transmitir' | 'pantalla' | 'mas';
const VISTAS: { id: Vista; label: string }[] = [
  { id: 'mando', label: 'Mando' },
  { id: 'apps', label: 'Apps' },
  { id: 'escribir', label: 'Escribir' },
  { id: 'transmitir', label: 'Transmitir' },
  { id: 'pantalla', label: 'Pantalla' },
  { id: 'mas', label: 'Más' },
];

export default function ControlTvScreen() {
  const pal = usePalette();
  const share = useSettings((s) => s.modelAccess) === 'all' && hasAllFilesAccess();
  const { tvs: todas, activa, agregar, quitar, elegir, renombrar } = useTvs();
  // La que se usó hace poco va primero: así se cambia de tele en un toque.
  const tvs = useMemo(() => [...todas].sort((a, b) => (b.usada ?? 0) - (a.usada ?? 0)), [todas]);
  const tv: Tv | undefined = tvs.find((t) => t.id === activa);
  const [vista, setVista] = useState<Vista>('mando');
  const [conectada, setConectada] = useState(false);
  const [estado, setEstado] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [nombre, setNombre] = useState('');
  const [dir, setDir] = useState('');
  const [dirPar, setDirPar] = useState('');
  const [codigo, setCodigo] = useState('');
  const [agregando, setAgregando] = useState(false);
  const [texto, setTexto] = useState('');
  const [url, setUrl] = useState('');
  const [orden, setOrden] = useState('');
  const [salida, setSalida] = useState('');
  const [apps, setApps] = useState<AppTv[]>([]);
  const [info, setInfo] = useState<InfoTv | null>(null);
  const [captura, setCaptura] = useState('');
  const [editando, setEditando] = useState(false);
  const [nombreEdit, setNombreEdit] = useState('');
  const [buscando, setBuscando] = useState(false);
  const [escaneo, setEscaneo] = useState<Escaneo | null>(null);
  const reproductor = useVerTorrent((st) => st.reproductor);
  const setReproductor = useVerTorrent((st) => st.setReproductor);
  const [servidor, setServidor] = useState(false);
  const cortarServidor = useRef<(() => void) | null>(null);
  const [vol, setVol] = useState(30);

  const correr = useCallback((script: string, segundos = 20) => linuxRun(script, share, segundos).then((raw) => raw.slice(raw.indexOf('\n') + 1)), [share]);

  const envio = useMemo(() => (tv && conectada ? crearEnvio(tv.direccion, (s) => correr(s, 10)) : null), [tv, conectada, correr]);

  const conectar = useCallback(
    async (t: Tv) => {
      setOcupado(true);
      setEstado('Conectando…');
      try {
        const prep = await correr(prepararTvScript(), 120);
        if (prep.includes('ADB:falta')) {
          setEstado('No hay adb en este equipo. En Debian se instala con «apt-get install adb»; en Windows: «winget install Google.PlatformTools».');
          setConectada(false);
          return;
        }
        const out = await correr(conectarTvScript(t.direccion), 30);
        const r = estadoConexionTv(out, t.direccion);
        setConectada(r.conectada);
        setEstado(r.conectada ? 'Conectada' : (r.motivo ?? 'No se pudo conectar.'));
        // Una tele sin nombre (solo su dirección) se nombra sola con su marca y modelo.
        if (r.conectada && t.nombre === t.direccion) {
          const datos = leerInfoTv(await correr(infoTvScript(t.direccion), 15).catch(() => ''));
          if (datos.modelo || datos.marca) useTvs.getState().renombrar(t.id, nombreSugeridoTv(datos, t.direccion));
        }
      } catch (e) {
        setConectada(false);
        setEstado(e instanceof Error ? e.message : 'No se pudo conectar.');
      } finally {
        setOcupado(false);
      }
    },
    [correr],
  );

  // Al elegir otra tele se vuelve a conectar.
  const ultima = useRef('');
  useEffect(() => {
    if (!tv || ultima.current === tv.id) return;
    ultima.current = tv.id;
    setConectada(false);
    setInfo(null);
    setApps([]);
    void conectar(tv);
  }, [tv, conectar]);

  const agregarTv = async () => {
    const d = normalizarDireccion(dir);
    if (!d) return Alert.alert('Dirección no válida', 'Escribe la IP de la tele, como 192.168.1.50 (el puerto 5555 se añade solo).');
    if (dirPar.trim() || codigo.trim()) {
      try {
        setOcupado(true);
        setEstado('Emparejando…');
        const out = await correr(emparejarTvScript(dirPar, codigo), 30);
        if (!/success/i.test(out)) {
          setEstado(out.trim().split('\n').pop() ?? 'No se pudo emparejar.');
          setOcupado(false);
          return;
        }
      } catch (e) {
        setOcupado(false);
        return Alert.alert('No se pudo emparejar', e instanceof Error ? e.message : String(e));
      }
    }
    const t = agregar(nombre, d);
    setOcupado(false);
    if (t) {
      setAgregando(false);
      setNombre('');
      setDir('');
      setDirPar('');
      setCodigo('');
    }
  };

  const buscarEnRed = async () => {
    setBuscando(true);
    setEscaneo(null);
    try {
      await correr(prepararTvScript(), 120);
      setEscaneo(leerEscaneoTv(await correr(escanearRedTvScript(), 60)));
    } catch (e) {
      Alert.alert('Buscar en la red', e instanceof Error ? e.message : String(e));
    } finally {
      setBuscando(false);
    }
  };
  const nuevasEnRed = escaneo ? escaneo.encontradas.filter((d) => !todas.some((t) => t.direccion === d)) : [];
  const registrarEncontrada = (d: string) => {
    const t = agregar('', d);
    if (t) setEscaneo((e) => (e ? { ...e, encontradas: e.encontradas.filter((x) => x !== d) } : e));
  };

  const detenerServidor = () => {
    cortarServidor.current?.();
    cortarServidor.current = null;
    void correr(pararServidorScript(), 10).catch(() => '');
    setServidor(false);
  };
  /** Presta el archivo por la red y le dice a la tele seleccionada que lo abra. */
  const verEnTv = async (rutaLinux: string, nombreArchivo: string) => {
    if (!tv) return;
    detenerServidor();
    try {
      const token = Array.from(await Crypto.getRandomBytesAsync(16), (b) => b.toString(16).padStart(2, '0')).join('');
      const url = await new Promise<string>((ok, mal) => {
        let listo = false;
        void runJob(
          servirArchivoScript(rutaLinux, token),
          true,
          `Prestando «${nombreArchivo}» a la tele…`,
          (l) => {
            const u = leerUrlServidor(l);
            if (u && !listo) {
              listo = true;
              ok(u);
            }
          },
          (c) => {
            cortarServidor.current = c;
          },
        )
          .then(() => {
            if (!listo) mal(new Error('No se pudo preparar el archivo para la tele.'));
            setServidor(false);
          })
          .catch(mal);
      });
      setServidor(true);
      const paquete = REPRODUCTORES_TV.find((r) => r.id === reproductor)?.paquete ?? '';
      const out = await correr(abrirVideoTvScript(tv.direccion, url, paquete), 20);
      if (/Error|unable|No activity/i.test(out)) Alert.alert('La tele no pudo abrirlo', `${out.trim().slice(-200)}\n\nInstala VLC o Kodi en la tele (pestaña Apps) y elígelo en «Reproductor».`);
    } catch (e) {
      Alert.alert('Ver en la tele', e instanceof Error ? e.message : String(e));
    }
  };
  useEffect(() => () => cortarServidor.current?.(), []);

  const tecla = (id: string, largo = false) => {
    const t = teclaDe(id);
    if (!t || !tv || !conectada) return;
    Vibration.vibrate(12);
    if (largo) void correr(teclaLargaScript(tv.direccion, t.code), 10);
    else envio?.tecla(t.code);
  };

  const ejecutar = async (script: string, titulo: string, segundos = 30) => {
    setOcupado(true);
    try {
      const out = await correr(script, segundos);
      setSalida(out.trim().slice(-2000));
      return out;
    } catch (e) {
      Alert.alert(titulo, e instanceof Error ? e.message : String(e));
      return '';
    } finally {
      setOcupado(false);
    }
  };

  const Tecla = ({ id, ancho = 64, alto = 56 }: { id: string; ancho?: number; alto?: number }) => {
    const t = teclaDe(id);
    if (!t) return null;
    return (
      <Pressable
        onPress={() => tecla(id)}
        onLongPress={() => tecla(id, true)}
        disabled={!conectada}
        accessibilityRole="button"
        accessibilityLabel={t.label}
        style={({ pressed }) => ({ minWidth: ancho, minHeight: alto, paddingHorizontal: 10, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: pal.line, backgroundColor: pressed ? pal.line : 'transparent', opacity: conectada ? 1 : 0.4 })}
      >
        <T weight="semibold" size={t.label.length > 4 ? 13 : 18} numberOfLines={1}>{t.label}</T>
      </Pressable>
    );
  };
  const Fila = ({ ids }: { ids: string[] }) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
      {ids.map((i) => <Tecla key={i} id={i} />)}
    </View>
  );

  const entrada = { borderWidth: 1, borderColor: pal.line, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, color: pal.ink, fontFamily: fonts.mono } as const;

  return (
    <Screen>
      <BackHeader title="Control remoto de TV" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        {/* P130: las teles registradas, a un toque; todo el mando actúa sobre la seleccionada. */}
        <Glass raised style={{ borderRadius: 22, padding: 14, gap: 10 }}>
          <T weight="semibold">📺 Tus TV</T>
          {tvs.length === 0 ? <T size={13} tone="muted">Aún no registraste ninguna. Busca en la red o agrégala con su IP. En la tele: Ajustes → Acerca de → toca 7 veces «Compilación» → Opciones de desarrollador → «Depuración por Wi-Fi» (o «Depuración USB»).</T> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {tvs.map((t) => (
              <Chip key={t.id} label={`${t.id === activa ? (conectada ? '🟢' : '⚪') : '📺'} ${t.nombre}`} soft={t.id !== activa} onPress={() => { elegir(t.id); if (t.id === activa && !conectada) void conectar(t); }} />
            ))}
          </View>
          {tv ? (
            <View style={{ gap: 6 }}>
              <T size={12} tone="muted">{`${tv.direccion}${estado ? ` · ${estado}` : ''}`}</T>
              {editando ? (
                <View style={{ gap: 6 }}>
                  <TextInput value={nombreEdit} onChangeText={setNombreEdit} placeholder="Nombre de esta tele" placeholderTextColor={pal.muted} maxLength={40} style={entrada} />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Pill label="Guardar nombre" small primary disabled={!nombreEdit.trim()} onPress={() => { renombrar(tv.id, nombreEdit); setEditando(false); }} />
                    <Pill label="Cancelar" small onPress={() => setEditando(false)} />
                  </View>
                </View>
              ) : (
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <Pill label="✏️ Nombre" small onPress={() => { setNombreEdit(tv.nombre); setEditando(true); }} />
                  <Pill label={conectada ? 'Reconectar' : 'Conectar'} small disabled={ocupado} onPress={() => void conectar(tv)} />
                  <Pill label="Quitar" small onPress={() => Alert.alert(`¿Quitar «${tv.nombre}»?`, 'Solo se borra de esta lista.', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Quitar', style: 'destructive', onPress: () => { void correr(desconectarTvScript(tv.direccion), 10).catch(() => ''); quitar(tv.id); } }])} />
                </View>
              )}
            </View>
          ) : estado ? <T size={13} tone="muted">{estado}</T> : null}
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Pill label={agregando ? 'Cerrar' : '＋ Agregar con su IP'} small onPress={() => setAgregando((v) => !v)} />
            <Pill label={buscando ? 'Buscando…' : '🔎 Buscar en la red'} small disabled={buscando || ocupado} onPress={() => void buscarEnRed()} />
          </View>
          {escaneo ? (
            <View style={{ gap: 6 }}>
              {escaneo.sinRed ? <T size={12} tone="muted">El teléfono no está en una red Wi-Fi.</T> : null}
              {!escaneo.sinRed && nuevasEnRed.length === 0 ? <T size={12} tone="muted">{`No encontré teles nuevas en ${escaneo.red ?? 'la red'}. La tele debe tener «Depuración por Wi-Fi» encendida.`}</T> : null}
              {nuevasEnRed.map((d) => (
                <View key={d} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <T size={13} style={{ flex: 1 }}>{`📺 ${d}`}</T>
                  <Pill label="Registrar" small primary onPress={() => registrarEncontrada(d)} />
                </View>
              ))}
            </View>
          ) : null}
          {agregando ? (
            <View style={{ gap: 8 }}>
              <TextInput value={nombre} onChangeText={setNombre} placeholder="Nombre (Sala, Cuarto…)" placeholderTextColor={pal.muted} style={entrada} />
              <TextInput value={dir} onChangeText={setDir} placeholder="IP de la tele: 192.168.1.50" placeholderTextColor={pal.muted} autoCapitalize="none" autoCorrect={false} keyboardType="numbers-and-punctuation" style={entrada} />
              <T size={12} tone="muted">Solo si tu tele es Android 11 o más y pide emparejar: en Depuración inalámbrica → «Vincular con código», escribe aquí su dirección con puerto y los 6 números.</T>
              <TextInput value={dirPar} onChangeText={setDirPar} placeholder="Dirección de vincular: 192.168.1.50:37215" placeholderTextColor={pal.muted} autoCapitalize="none" autoCorrect={false} keyboardType="numbers-and-punctuation" style={entrada} />
              <TextInput value={codigo} onChangeText={setCodigo} placeholder="Código de 6 números" placeholderTextColor={pal.muted} keyboardType="number-pad" maxLength={6} style={entrada} />
              <Pill label="Agregar y conectar" primary disabled={ocupado} onPress={() => void agregarTv()} />
              <T size={12} tone="muted">La primera vez, la tele pregunta «¿Permitir depuración?»: acepta con «Permitir siempre». Si no le pones nombre, se lo pone sola al conectar.</T>
            </View>
          ) : null}
        </Glass>

        {tv ? (
          <>
            <Glass style={{ borderRadius: 18, padding: 10, gap: 8 }}>
              <T size={12} weight="semibold">{`Controlando: 📺 ${tv.nombre}${conectada ? '' : ' (sin conexión)'}`}</T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {VISTAS.map((v) => <Chip key={v.id} label={v.label} soft={vista !== v.id} onPress={() => setVista(v.id)} />)}
              </View>
            </Glass>

            {vista === 'mando' ? (
              <Glass raised style={{ borderRadius: 22, padding: 14, gap: 12 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Tecla id="encender" ancho={110} />
                  <Tecla id="fuente" ancho={80} />
                  <Tecla id="mute" ancho={80} />
                </View>
                <View style={{ alignItems: 'center', gap: 8 }}>
                  <Tecla id="arriba" ancho={84} alto={64} />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Tecla id="izquierda" ancho={84} alto={64} />
                    <Tecla id="ok" ancho={84} alto={64} />
                    <Tecla id="derecha" ancho={84} alto={64} />
                  </View>
                  <Tecla id="abajo" ancho={84} alto={64} />
                </View>
                <Fila ids={['atras', 'inicio', 'menu']} />
                <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
                  <View style={{ gap: 8 }}><Tecla id="vol+" /><Tecla id="vol-" /></View>
                  <View style={{ gap: 8, justifyContent: 'center' }}><Tecla id="play" /><Tecla id="rew" /></View>
                  <View style={{ gap: 8 }}><Tecla id="ch+" /><Tecla id="ch-" /></View>
                </View>
                <Fila ids={['ant', 'stop', 'sig', 'ff']} />
                <Fila ids={['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8', 'n9', 'n0']} />
                <Fila ids={['guia', 'info', 'ajustes', 'buscar', 'subtitulos']} />
                <Fila ids={['rojo', 'verde', 'amarillo', 'azul']} />
                <T size={12} tone="muted">Mantén pulsada una tecla para la pulsación larga (por ejemplo, Inicio).</T>
              </Glass>
            ) : null}

            {vista === 'apps' ? (
              <Glass raised style={{ borderRadius: 22, padding: 14, gap: 10 }}>
                <SectionLabel>De siempre</SectionLabel>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {APPS_CONOCIDAS.map((a) => (
                    <Chip key={a.paquete} label={`${a.icono} ${a.nombre}`} soft onPress={() => void ejecutar(lanzarAppTvScript(tv.direccion, a.paquete), a.nombre, 15)} />
                  ))}
                </View>
                <Pill label="Ver las apps de esta tele" small disabled={!conectada || ocupado} onPress={async () => setApps(leerAppsTv(await ejecutar(appsTvScript(tv.direccion), 'Apps', 30)))} />
                {apps.map((a) => (
                  <View key={a.paquete} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={{ flex: 1 }}>
                      <T size={13} numberOfLines={1}>{a.tipo === 'tv' ? '📺 ' : ''}{nombreDeApp(a.paquete)}</T>
                    </View>
                    <Pill label="Abrir" small onPress={() => void ejecutar(lanzarAppTvScript(tv.direccion, a.paquete), a.paquete, 15)} />
                    <Pill label="Cerrar" small onPress={() => void ejecutar(cerrarAppTvScript(tv.direccion, a.paquete), a.paquete, 15)} />
                  </View>
                ))}
              </Glass>
            ) : null}

            {vista === 'escribir' ? (
              <Glass raised style={{ borderRadius: 22, padding: 14, gap: 10 }}>
                <SectionLabel>Escribir en la tele</SectionLabel>
                <T size={12} tone="muted">Abre el buscador o el campo en la tele y escribe aquí. Solo letras sin tilde, números y signos comunes.</T>
                <TextInput value={texto} onChangeText={setTexto} placeholder="Texto" placeholderTextColor={pal.muted} autoCapitalize="none" style={entrada} />
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <Pill label="Escribir" primary disabled={!conectada || !texto} onPress={() => { try { void ejecutar(textoTvScript(tv.direccion, texto), 'Escribir', 15); } catch (e) { Alert.alert('Escribir', e instanceof Error ? e.message : String(e)); } }} />
                  <Pill label="⌫ Borrar" disabled={!conectada} onPress={() => tecla('borrar')} />
                  <Pill label="Enter" disabled={!conectada} onPress={() => tecla('enter')} />
                </View>
              </Glass>
            ) : null}

            {vista === 'transmitir' ? (
              <View style={{ gap: 12 }}>
                <Glass raised style={{ borderRadius: 22, padding: 14, gap: 10 }}>
                <SectionLabel>Abrir un enlace en la tele</SectionLabel>
                <TextInput value={url} onChangeText={setUrl} placeholder="https://youtu.be/…" placeholderTextColor={pal.muted} autoCapitalize="none" autoCorrect={false} keyboardType="url" style={entrada} />
                <Pill label="Abrir en la tele" disabled={!conectada || !url} onPress={() => { try { void ejecutar(abrirUrlTvScript(tv.direccion, url), 'Enlace', 15); } catch (e) { Alert.alert('Enlace', e instanceof Error ? e.message : String(e)); } }} />
                  <SectionLabel>Reproductor en la tele</SectionLabel>
                  <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                    {REPRODUCTORES_TV.map((r) => <Chip key={r.id} label={r.nombre} soft={reproductor !== r.id} onPress={() => setReproductor(r.id)} />)}
                  </View>
                  <T size={12} tone="muted">Para videos del teléfono la tele necesita un reproductor (VLC o Kodi). «Automático» usa el que tenga.</T>
                  {servidor ? <Pill label="⏹ Dejar de prestar el video" small onPress={detenerServidor} /> : null}
                  <Pill label="Abrir Transmitir completo (cola, navegador, fotos)" small onPress={() => router.push('/transmitir')} />
                </Glass>
                <TorrentTransmitir
                  alVerCola={() => router.push('/transmitir')}
                  accionesArchivo={(ruta, nom) => <Pill label={`▶ Ver en ${tv.nombre}`} small disabled={!conectada} onPress={() => void verEnTv(ruta, nom)} />}
                />
              </View>
            ) : null}

            {vista === 'pantalla' ? (
              <Glass raised style={{ borderRadius: 22, padding: 14, gap: 10 }}>
                <Pill
                  label="📸 Ver la pantalla de la tele"
                  primary
                  disabled={!conectada || ocupado}
                  onPress={async () => {
                    const out = await ejecutar(capturaTvScript(tv.direccion), 'Captura', 30);
                    setCaptura(out.includes('CAPTURA:no') ? '' : `${fileUri(`${CARPETA_CAPTURAS_TV}/captura.png`)}?t=${Date.now()}`);
                    if (out.includes('CAPTURA:no')) Alert.alert('Captura', 'La tele no entregó la imagen (algunas apps protegen la pantalla).');
                  }}
                />
                {captura ? <Image source={{ uri: captura }} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 14 }} resizeMode="contain" /> : null}
                <Pill label="Ver datos de la tele" small disabled={!conectada || ocupado} onPress={async () => setInfo(leerInfoTv(await ejecutar(infoTvScript(tv.direccion), 'Datos', 20)))} />
                {info ? (
                  <View style={{ gap: 2 }}>
                    <T size={13}>{info.marca} {info.modelo} · Android {info.android}</T>
                    <T size={13} tone="muted">{info.encendida === null ? '' : info.encendida ? '🟢 Encendida' : '💤 En reposo'}{info.enPantalla ? ` · en pantalla: ${nombreDeApp(info.enPantalla)}` : ''}</T>
                  </View>
                ) : null}
              </Glass>
            ) : null}

            {vista === 'mas' ? (
              <Glass raised style={{ borderRadius: 22, padding: 14, gap: 10 }}>
                <SectionLabel>{`Volumen de la tele (${vol})`}</SectionLabel>
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  {[0, 15, 30, 50, 75].map((n) => (
                    <Chip key={n} label={String(n)} soft={vol !== n} onPress={() => { setVol(n); void ejecutar(volumenTvScript(tv.direccion, n), 'Volumen', 15); }} />
                  ))}
                </View>
                <SectionLabel>Orden de adb (avanzado)</SectionLabel>
                <T size={12} tone="muted">Se ejecuta tal cual en la tele con «adb shell». Puede cambiar o borrar cosas de ella.</T>
                <TextInput value={orden} onChangeText={setOrden} placeholder="pm list packages" placeholderTextColor={pal.muted} autoCapitalize="none" autoCorrect={false} style={entrada} />
                <Pill label="Ejecutar" disabled={!conectada || !orden || ocupado} onPress={() => { try { void ejecutar(ordenLibreTvScript(tv.direccion, orden), 'Orden', 70); } catch (e) { Alert.alert('Orden', e instanceof Error ? e.message : String(e)); } }} />
                <Pill label="Reiniciar la tele" danger disabled={!conectada} onPress={() => Alert.alert('¿Reiniciar la tele?', 'Se apaga y vuelve a encender; habrá que reconectar.', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Reiniciar', style: 'destructive', onPress: () => { void ejecutar(reiniciarTvScript(tv.direccion), 'Reiniciar', 20); setConectada(false); } }])} />
              </Glass>
            ) : null}

            {salida ? (
              <Glass style={{ borderRadius: 18, padding: 12 }}>
                <T size={12} tone="muted" style={{ fontFamily: fonts.mono }} selectable>{salida}</T>
              </Glass>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
