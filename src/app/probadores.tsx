/**
 * P065: «Probadores con IA» (menú «⋮» de un proyecto del Taller). Prepara el repositorio de probadores, guarda la llave del motor como
 * secreto de GitHub, lanza la prueba con los teléfonos elegidos, sigue su avance y muestra los hallazgos descifrados en el teléfono, con
 * sus capturas y «🛠 Al Taller» para que el agente lo arregle.
 */
import { linuxState, terminalQueue } from '@pyrohorns/llama/src/terminal';
import { hasAllFilesAccess } from '@pyrohorns/llama';
import { File } from 'expo-file-system';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Linking, Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { ImageViewer } from '@/components/image-viewer';
import { SectionLabel } from '@/components/list';
import { Markdown } from '@/components/markdown';
import { Chip, Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { runJob } from '@/lib/linux-job';
import { fileUri } from '@/lib/model-files';
import {
  GRAVEDAD,
  MOTORES,
  ESPECIALISTAS,
  ESPECIALISTAS_TODOS,
  IMPLACABLE,
  PERSONAS,
  PERSONAS_POR_DEFECTO,
  claveHallazgo,
  detectarScript,
  estadoScript,
  hallazgosOrdenados,
  hallazgosParaEnviar,
  lanzamientoValido,
  lanzarScript,
  leerDeteccion,
  leerEstado,
  leerRecogida,
  leerRun,
  leerRunId,
  mensajeParaTaller,
  mensajeVariosParaTaller,
  minutosEstimados,
  motorDe,
  ordenSecreto,
  personaDe,
  prepararScript,
  recogerScript,
  runScript,
  rutaEnTelefono,
  secretoOpencodeScript,
  type EstadoProbadores,
  type EstadoRun,
  type Hallazgo,
  type Motor,
} from '@/lib/probadores';
import { useProbadores, type PruebaGuardada } from '@/store/probadores';
import { useSettings } from '@/store/settings';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';

const ultimas = (s: string) => s.split('\n').filter(Boolean).slice(-3).join('\n');
const COLOR_GRAVEDAD: Record<string, string> = { blocker: '#ef5b5b', major: '#f5b942', minor: '#8fb3ff', cosmetic: '#8fe3b2' };

/** Escribe una orden en la terminal de Debian (para pegar una llave sin que la vea la app). */
function enTerminal(orden: string) {
  terminalQueue('debian#probadores', `${orden}\r`);
  router.push({ pathname: '/terminal/[kind]', params: { kind: 'debian', session: 'probadores' } });
}

export default function ProbadoresScreen() {
  const pal = usePalette();
  const { path = '', name = '' } = useLocalSearchParams<{ path?: string; name?: string }>();
  const share = useSettings((s) => s.modelAccess) === 'all' && hasAllFilesAccess();
  const st = useProbadores();
  const [estado, setEstado] = useState<EstadoProbadores | null | undefined>(undefined);
  const [app, setApp] = useState<{ repo: string | null; appId: string | null } | undefined>(undefined);
  const [trabajo, setTrabajo] = useState<string | null>(null);
  const [runs, setRuns] = useState<Record<number, EstadoRun>>({});
  const [foto, setFoto] = useState<{ url: string; alt: string } | null>(null);
  const [informe, setInforme] = useState<{ titulo: string; texto: string } | null>(null);
  const workspace = useMemo(() => {
    try {
      return linuxState('debian').workspace ?? null;
    } catch {
      return null;
    }
  }, []);

  const motor = motorDe(st.motor);
  const modelo = st.modelo[st.motor] ?? motor.modelos[0]!.id;
  const appId = st.appIds[path] || app?.appId || '';
  const pruebas = st.pruebas.filter((p) => p.proyecto === path);
  const llave = !!estado?.secretos.includes(motor.secreto);

  const mirar = useCallback(async () => {
    try {
      const r = await runJob(estadoScript(), false, 'Mirando los probadores…');
      if (r.output.includes('FALTA_GH') || r.output.includes('FALTA_SESION_GH')) return setEstado(null);
      setEstado(leerEstado(r.output));
    } catch {
      setEstado(null);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void mirar();
    }, [mirar]),
  );
  useEffect(() => {
    if (!path) return;
    void runJob(detectarScript(path), share, 'Leyendo el proyecto…')
      .then((r) => setApp(leerDeteccion(r.output)))
      .catch(() => setApp({ repo: null, appId: null }));
  }, [path, share]);

  /** Un trabajo largo con su aviso; devuelve la salida o null si falló (ya avisado). */
  const hacer = async (titulo: string, script: string): Promise<string | null> => {
    if (trabajo) return null;
    setTrabajo(titulo);
    try {
      const r = await runJob(script, false, titulo);
      if (r.output.includes('FALTA_GH')) return (Alert.alert('Falta GitHub CLI', 'Instala Debian y GitHub (Perfil → Inicio de sesión → GitHub).'), null);
      if (r.output.includes('FALTA_SESION_GH')) return (Alert.alert('Falta iniciar sesión en GitHub', 'Perfil → Inicio de sesión → GitHub.'), null);
      if (r.code !== 0) return (Alert.alert('No se pudo', ultimas(r.output) || `Código ${r.code}`), null);
      return r.output;
    } catch (e) {
      Alert.alert('No se pudo', e instanceof Error ? e.message : String(e));
      return null;
    } finally {
      setTrabajo(null);
    }
  };

  const preparar = async () => {
    if ((await hacer('Preparando los probadores…', prepararScript())) !== null) await mirar();
  };

  const guardarLlave = async (m: Motor) => {
    if (m !== 'opencode') return enTerminal(ordenSecreto(m));
    // OpenCode: la clave ya está en Debian si se puso en Inicio de sesión; si no, se pega en la terminal.
    setTrabajo('Guardando la clave de OpenCode…');
    try {
      const r = await runJob(secretoOpencodeScript(), false, 'Guardando la clave de OpenCode…');
      if (r.code === 0 && r.output.includes('LISTO')) await mirar();
      else enTerminal(ordenSecreto('opencode'));
    } finally {
      setTrabajo(null);
    }
  };

  const lanzar = async () => {
    const l = { appRepo: app?.repo ?? '', appId, personas: st.personas, modelo };
    const err = lanzamientoValido(l);
    if (err) return Alert.alert('Falta algo', err);
    const salida = await hacer(`Lanzando ${l.personas.length} probadores…`, lanzarScript(l));
    const id = salida ? leerRunId(salida) : null;
    if (salida && !id) return Alert.alert('Lanzado', 'GitHub aceptó la prueba, pero aún no aparece. Toca «Actualizar» en un momento.');
    if (id) st.agregar({ id, proyecto: path, appRepo: l.appRepo, motor: st.motor, modelo, personas: l.personas, fecha: Date.now() });
  };

  const actualizar = useCallback(async (p: PruebaGuardada, quieto = false) => {
    try {
      const r = await runJob(runScript(p.id), false, quieto ? 'Mirando la prueba…' : `Prueba ${p.id}…`);
      const e = leerRun(r.output);
      if (!e) return;
      setRuns((x) => ({ ...x, [p.id]: e }));
      if (e.estado === 'terminado' && !p.terminado) useProbadores.getState().actualizar(p.id, { terminado: true, correcto: e.correcto });
    } catch {
      // sin red: se vuelve a mirar
    }
  }, []);

  // Mientras haya pruebas sin terminar y esta pantalla esté abierta, se mira cada minuto.
  const enCurso = pruebas.filter((p) => !p.terminado).map((p) => p.id).join(',');
  const pruebasRef = useRef(pruebas);
  pruebasRef.current = pruebas;
  useEffect(() => {
    if (!enCurso) return;
    const mira = () => pruebasRef.current.filter((p) => !p.terminado).forEach((p) => void actualizar(p, true));
    mira();
    const t = setInterval(mira, 60_000);
    return () => clearInterval(t);
  }, [enCurso, actualizar]);

  const recoger = async (p: PruebaGuardada) => {
    const salida = await hacer('Bajando y descifrando los informes…', recogerScript(p.id));
    const rec = salida ? leerRecogida(salida) : null;
    if (salida && !rec) return Alert.alert('Sin informes', ultimas(salida));
    if (rec) st.actualizar(p.id, { recogida: rec });
  };

  const verInforme = async (persona: string, ruta: string) => {
    const real = rutaEnTelefono(ruta, workspace);
    if (!real) return;
    try {
      setInforme({ titulo: `Informe de ${personaDe(persona)?.nombre ?? persona}`, texto: await new File(fileUri(real)).text() });
    } catch {
      Alert.alert('No se pudo abrir el informe', ruta);
    }
  };

  const variosAlTaller = (lista: (Hallazgo & { persona: string })[], descartados: string[], soloBloquean: boolean) =>
    router.push({
      pathname: '/taller-chat',
      params: { path, name, prefill: mensajeVariosParaTaller(hallazgosParaEnviar(lista, descartados, soloBloquean)) },
    });

  const alTaller = (h: Hallazgo & { persona: string }) =>
    router.push({ pathname: '/taller-chat', params: { path, name, prefill: mensajeParaTaller(h) } });

  const togglePersona = (id: string) => st.setPersonas(st.personas.includes(id) ? st.personas.filter((x) => x !== id) : [...st.personas, id]);
  const [min, max] = minutosEstimados(st.personas.length);

  return (
    <Screen keyboard>
      <BackHeader title="🧪 Probadores con IA" subtitle={name || 'Agentes que usan tu app en teléfonos virtuales'} />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }} keyboardShouldPersistTaps="handled">
        <Glass raised fire style={{ borderRadius: 24, padding: 16, gap: 6 }}>
          <T size={13}>
            Agentes de IA usan el APK de este proyecto en teléfonos Android virtuales de GitHub, como usuarios nuevos, y anotan lo que falla
            con capturas: texto cortado, botones tapados, pantallas que no se entienden. Corren todos a la vez y los informes llegan cifrados:
            solo este teléfono puede leerlos.
          </T>
          <T size={11} tone="muted">
            Usa la plantilla libre mobile-agent-testers (MIT) en tu repositorio «pyrohorns-probadores» (público: GitHub no cobra). Los agentes
            no son exactos: algún aviso puede ser del emulador y no de tu app.
          </T>
        </Glass>

        <SectionLabel>1 · Repositorio de probadores</SectionLabel>
        <Glass raised style={{ borderRadius: 22, padding: 12, gap: 8 }}>
          {estado === undefined ? (
            <T size={13} tone="muted">Mirando…</T>
          ) : estado === null ? (
            <T size={13}>Hace falta Debian con GitHub y tu sesión iniciada (Perfil → Inicio de sesión → GitHub).</T>
          ) : estado.preparado ? (
            <>
              <T size={13}>🟢 Listo: {estado.repo}</T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Chip label="Abrir en GitHub" soft onPress={() => void Linking.openURL(`https://github.com/${estado.repo}`)} />
                <Chip label="Preparar de nuevo" soft onPress={() => void preparar()} />
              </View>
            </>
          ) : (
            <>
              <T size={13}>Crea tu repositorio desde la plantilla, una clave propia para los informes (la privada se queda en este teléfono) y deja todo listo.</T>
              <View style={{ flexDirection: 'row' }}>
                <Pill small primary disabled={!!trabajo} label={trabajo ?? 'Preparar'} onPress={() => void preparar()} />
              </View>
            </>
          )}
        </Glass>

        <SectionLabel>2 · Quién prueba</SectionLabel>
        <Glass raised style={{ borderRadius: 22, padding: 12, gap: 8 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {MOTORES.map((m) => (
              <Pill key={m.id} small primary={st.motor === m.id} label={m.nombre} onPress={() => st.setMotor(m.id)} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {motor.modelos.map((x) => (
              <Pill key={x.id} small primary={modelo === x.id} label={x.nombre} onPress={() => st.setModelo(st.motor, x.id)} />
            ))}
          </View>
          <T size={11} tone="muted">{motor.nota}</T>
          {estado?.preparado ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <T size={12}>{llave ? `🟢 Llave guardada en GitHub (${motor.secreto})` : `⚪ Falta la llave de ${motor.nombre}`}</T>
              <Chip label={llave ? 'Cambiar la llave' : 'Guardar la llave'} soft onPress={() => void guardarLlave(st.motor)} />
            </View>
          ) : null}
          {estado?.preparado && !llave ? (
            <T size={11} tone="muted">
              {st.motor === 'claude'
                ? 'Se abre la terminal con «claude setup-token»: entra con tu cuenta, copia el token y pégalo donde lo pide. Va directo a GitHub.'
                : st.motor === 'opencode'
                ? 'Si ya pusiste tu clave en Inicio de sesión → OpenCode, se usa esa. Si no, la terminal te pide pegarla.'
                : 'La terminal te pide pegar la clave de API de OpenAI. Va directo a GitHub, no queda en el teléfono.'}
            </T>
          ) : null}
        </Glass>

        <Pill label="📱 Probar en otro teléfono o tablet real (por Wi-Fi)" small onPress={() => router.push('/probador-real' as never)} />
        <SectionLabel>{`3 · Teléfonos (${st.personas.length})`}</SectionLabel>
        <Glass raised style={{ borderRadius: 22, padding: 12, gap: 8 }}>
          <T size={12} weight="bold">Generales: cada uno mira toda la app a su manera</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {PERSONAS.map((p) => (
              <Pill key={p.id} small primary={st.personas.includes(p.id)} label={`${p.emoji} ${p.nombre}`} onPress={() => togglePersona(p.id)} />
            ))}
          </View>
          <T size={12} weight="bold">Especialistas: cada uno revisa a fondo una parte de la app</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {ESPECIALISTAS.map((p) => (
              <Pill key={p.id} small primary={st.personas.includes(p.id)} label={`${p.emoji} ${p.nombre}`} onPress={() => togglePersona(p.id)} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            <Pill small label={`Los ${ESPECIALISTAS_TODOS.length} especialistas`} onPress={() => st.setPersonas([...ESPECIALISTAS_TODOS])} />
            <Pill small label="Los 7 de siempre" onPress={() => st.setPersonas([...PERSONAS_POR_DEFECTO])} />
            <Pill small label="Todos" onPress={() => st.setPersonas([...PERSONAS.map((x) => x.id), ...ESPECIALISTAS_TODOS])} />
          </View>
          {st.personas.map((id) => personaDe(id)).filter(Boolean).length ? (
            <T size={11} tone="muted">{st.personas.map((id) => personaDe(id)).filter(Boolean).map((p) => `${p!.nombre}: ${p!.detalle}`).join(' · ')}</T>
          ) : null}
          <T size={11} tone="muted">
            Estimado: ≈ {min}–{max} min (todos a la vez). Cada agente trabaja 4–8 min; el resto es bajar el APK y arrancar los teléfonos.
          </T>
          {st.personas.includes(IMPLACABLE) ? (
            <T size={11} tone="muted">☠️ Némesis revisa toda la app con hasta 800 acciones: tarda cerca de 2 horas y gasta bastante más de tu plan que un especialista.</T>
          ) : null}
        </Glass>

        <SectionLabel>4 · Qué app</SectionLabel>
        <Glass raised style={{ borderRadius: 22, padding: 12, gap: 8 }}>
          <T size={12}>{app === undefined ? 'Leyendo el proyecto…' : app.repo ? `APK del último run correcto de Actions de ${app.repo}` : '⚪ El proyecto no está en GitHub: súbelo primero (menú ⋮ → Subir a GitHub) y que sus Actions compilen un APK.'}</T>
          <TextInput
            value={appId}
            onChangeText={(t) => st.setAppId(path, t.trim())}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="Id de Android (com.ejemplo.app)"
            accessibilityLabel="Id de Android de la app"
            placeholderTextColor={pal.muted}
            style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, color: pal.ink, fontFamily: fonts.mono }}
          />
          <View style={{ flexDirection: 'row' }}>
            <Pill
              primary
              disabled={!!trabajo || !estado?.preparado || !llave || !app?.repo || !appId || !st.personas.length}
              label={trabajo ?? `▶ Lanzar ${st.personas.length} probadores`}
              onPress={() => void lanzar()}
            />
          </View>
        </Glass>

        {pruebas.length ? <SectionLabel>Pruebas</SectionLabel> : null}
        {pruebas.map((p) => {
          const e = runs[p.id];
          const hechos = e?.telefonos.filter((t) => t.terminado).length ?? 0;
          const total = e?.telefonos.length || p.personas.length;
          const lista = p.recogida ? hallazgosOrdenados(p.recogida) : [];
          const descartados = p.descartados ?? [];
          const nTodos = hallazgosParaEnviar(lista, descartados, false).length;
          const nBloquean = hallazgosParaEnviar(lista, descartados, true).length;
          return (
            <Glass key={p.id} raised style={{ borderRadius: 22, padding: 12, gap: 8 }}>
              <T size={13} weight="semibold">
                {new Date(p.fecha).toLocaleString('es')} · {motorDe(p.motor).nombre} · {p.personas.length} teléfonos
              </T>
              <T size={12} tone="muted">
                {p.recogida
                  ? `${lista.length} hallazgos de ${p.recogida.personas.length} probadores`
                  : p.terminado
                  ? p.correcto
                    ? '✓ Terminada: baja los informes para verlos'
                    : '⚠ Terminada con fallos: baja lo que haya'
                  : e
                  ? e.estado === 'en-cola'
                    ? 'En cola en GitHub…'
                    : `En curso: ${hechos} de ${total} teléfonos terminados`
                  : 'Mirando…'}
              </T>
              {e?.fallaApk && !p.recogida ? (
                <T size={11} tone="muted">
                  Falló el paso del APK. Si es porque GitHub no deja bajarlo con su token propio, crea una llave de solo lectura (pública) y vuelve a lanzar.
                </T>
              ) : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {!p.terminado ? <Chip label="Actualizar" soft onPress={() => void actualizar(p)} /> : null}
                {p.terminado ? <Chip label={p.recogida ? 'Bajar de nuevo' : '⬇ Bajar los informes'} onPress={() => void recoger(p)} /> : null}
                {e?.fallaApk ? <Chip label="Llave para el APK" soft onPress={() => enTerminal(ordenSecreto('apk'))} /> : null}
                {e?.url ? <Chip label="Ver en GitHub" soft onPress={() => void Linking.openURL(e.url)} /> : null}
                <Chip label="Quitar" soft onPress={() => st.quitar(p.id)} />
              </View>
              {p.recogida?.personas.map((r) => (
                <View key={r.persona} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                  <T size={12}>
                    {personaDe(r.persona)?.emoji ?? '📱'} {personaDe(r.persona)?.nombre ?? r.persona}
                    {r.nota != null ? ` · ${r.nota}/10` : ''} · {r.hallazgos.length} hallazgos
                    {r.capturas ? ` · ${r.capturas} capturas` : ''}
                    {r.cierres ? ` · ⚠ la app se cerró o se colgó ${r.cierres} ${r.cierres === 1 ? 'vez' : 'veces'}` : ''}
                    {r.costo != null && r.costo > 0 ? ` · US$ ${r.costo.toFixed(2)}` : ''}
                    {r.error ? ` · ${r.error}` : ''}
                  </T>
                  {r.informe ? <Chip label="📄 Informe" soft onPress={() => void verInforme(r.persona, r.informe!)} /> : null}
                </View>
              ))}
              {lista.length ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <Chip label={`🛠 Bloquean (${nBloquean}) al Taller`} soft={!nBloquean} onPress={nBloquean ? () => variosAlTaller(lista, descartados, true) : undefined} />
                  <Chip label={`🛠 Todos (${nTodos}) al Taller`} soft={!nTodos} onPress={nTodos ? () => variosAlTaller(lista, descartados, false) : undefined} />
                </View>
              ) : null}
              {lista.length ? (
                <T size={11} tone="muted">
                  Se mandan en un solo mensaje, del más grave al menos y sin repetidos. Los descartados no van.
                </T>
              ) : null}
              {lista.map((h, i) => {
                const descartado = descartados.includes(claveHallazgo(h));
                const fotos = h.capturas.map((c) => rutaEnTelefono(c, workspace)).filter((x): x is string => !!x);
                return (
                  <View key={`${h.persona}-${i}`} style={{ flexDirection: 'row', gap: 10, borderTopWidth: 1, borderTopColor: pal.line, paddingTop: 8, opacity: descartado ? 0.5 : 1 }}>
                    {fotos[0] ? (
                      <Pressable onPress={() => setFoto({ url: fileUri(fotos[0]!), alt: h.titulo })} accessibilityLabel={`Ver la captura de «${h.titulo}»`}>
                        <Image source={{ uri: fileUri(fotos[0]) }} style={{ width: 46, height: 82, borderRadius: 6 }} resizeMode="cover" />
                      </Pressable>
                    ) : null}
                    <View style={{ flex: 1, gap: 4 }}>
                      <T size={11} weight="semibold" style={{ color: COLOR_GRAVEDAD[h.gravedad.toLowerCase()] ?? pal.muted }}>
                        {(GRAVEDAD[h.gravedad.toLowerCase()] ?? h.gravedad).toUpperCase()}
                      </T>
                      <T size={13}>{h.titulo}</T>
                      <T size={11} tone="muted">
                        {personaDe(h.persona)?.nombre ?? h.persona}
                        {h.pantalla ? ` · ${h.pantalla}` : ''}
                        {fotos.length > 1 ? ` · ${fotos.length} capturas` : ''}
                      </T>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                        {fotos.slice(1).map((f, k) => (
                          <Chip key={f} label={`Captura ${k + 2}`} soft onPress={() => setFoto({ url: fileUri(f), alt: h.titulo })} />
                        ))}
                        <Chip label="🛠 Al Taller" onPress={() => alTaller(h)} />
                        <Chip label={descartado ? '↩ Volver a incluir' : '🚫 Descartar'} soft onPress={() => st.alternarDescartado(p.id, claveHallazgo(h))} />
                      </View>
                    </View>
                  </View>
                );
              })}
            </Glass>
          );
        })}
      </ScrollView>
      {foto ? <ImageViewer url={foto.url} alt={foto.alt} onClose={() => setFoto(null)} /> : null}
      <Modal visible={!!informe} animationType="slide" onRequestClose={() => setInforme(null)}>
        <Screen>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6 }}>
            <T size={17} weight="semibold" style={{ flex: 1 }}>{informe?.titulo ?? 'Informe'}</T>
            <Pill small label="Cerrar" onPress={() => setInforme(null)} />
          </View>
          <ScrollView contentContainerStyle={{ padding: 14 }}>
            <Markdown text={informe?.texto ?? ''} selectable />
          </ScrollView>
        </Screen>
      </Modal>
    </Screen>
  );
}
