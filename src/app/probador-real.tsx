/**
 * P126: «Probador en un equipo real». El mismo agente de los Probadores con IA, pero manejando por adb (Wi-Fi) otro teléfono o tablet
 * Android de verdad: prepara el sitio de trabajo, empareja y conecta, lanza al agente y muestra su avance y sus hallazgos.
 */
import { hasAllFilesAccess } from '@pyrohorns/llama';
import { linuxRun, linuxState } from '@pyrohorns/llama/src/terminal';
import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Platform, ScrollView, TextInput, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { SectionLabel } from '@/components/list';
import { Chip, Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { slotEnv } from '@/lib/cuentas-dobles';
import { runJob } from '@/lib/linux-job';
import { fileUri } from '@/lib/model-files';
import { ESPECIALISTAS, IMPLACABLE, PERSONAS, claveHallazgo, hallazgosParaEnviar, mensajeVariosParaTaller, personaDe, rutaEnTelefono } from '@/lib/probadores';
import {
  APP_ID_PYROHORNS,
  RUNS_DEBIAN,
  avanceRealScript,
  conectarScript,
  dispositivosScript,
  emparejarScript,
  informeRealScript,
  lanzarRealScript,
  leerAvanceReal,
  leerEquipos,
  leerInformeReal,
  leerResultadoAdb,
  motivoDeSalida,
  pararRealScript,
  prepararRealScript,
  turnosDe,
  type AvanceReal,
  type Equipo,
  type InformeReal,
} from '@/lib/probador-real';
import { useSettings } from '@/store/settings';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';

export default function ProbadorRealScreen() {
  const pal = usePalette();
  const share = useSettings((s) => s.modelAccess) === 'all' && hasAllFilesAccess();
  const cuentaClaude = useSettings((s) => s.cuentaAgente.claude) ?? 'app';
  const [listo, setListo] = useState(false);
  const [equipos, setEquipos] = useState<Equipo[]>([]);
  const [serie, setSerie] = useState('');
  const [dirPar, setDirPar] = useState('');
  const [codigo, setCodigo] = useState('');
  const [dirCon, setDirCon] = useState('');
  const [quien, setQuien] = useState(IMPLACABLE);
  const [apk, setApk] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [corriendo, setCorriendo] = useState(false);
  const [avance, setAvance] = useState<AvanceReal | null>(null);
  const [informe, setInforme] = useState<InformeReal[]>([]);
  const parar = useRef<(() => void) | null>(null);

  const correr = useCallback((s: string, seg = 30) => linuxRun(s, share, seg).then((raw) => raw.slice(raw.indexOf('\n') + 1)), [share]);

  const mirar = useCallback(async () => {
    const out = await correr(dispositivosScript(), 20).catch(() => '');
    const lista = leerEquipos(out);
    setEquipos(lista);
    setSerie((s) => (lista.some((e) => e.serie === s && e.estado === 'device') ? s : (lista.find((e) => e.estado === 'device')?.serie ?? '')));
  }, [correr]);

  const preparar = async () => {
    setOcupado(true);
    setAviso('Preparando el sitio de trabajo…');
    try {
      const out = await correr(prepararRealScript(), 300);
      const ok = out.includes('LISTO:');
      setListo(ok);
      setAviso(ok ? 'Listo.' : (out.trim().split('\n').slice(-3).join(' ') || 'No se pudo preparar.'));
      if (ok) await mirar();
    } finally {
      setOcupado(false);
    }
  };

  const conAdb = async (script: string, ok: string) => {
    setOcupado(true);
    try {
      const out = await correr(script, 40);
      const r = leerResultadoAdb(out);
      setAviso(r.ok ? ok : r.motivo);
      await mirar();
    } catch (e) {
      setAviso(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  };

  const leerAvance = useCallback(async () => {
    const out = await correr(avanceRealScript(RUNS_DEBIAN), 15).catch(() => '');
    setAvance(leerAvanceReal(out));
  }, [correr]);

  const leerInforme = useCallback(async () => {
    setInforme(leerInformeReal(await correr(informeRealScript(RUNS_DEBIAN), 30).catch(() => '')));
  }, [correr]);

  useEffect(() => {
    void mirar();
  }, [mirar]);

  // Mientras prueba, mira su avance cada 15 s.
  useEffect(() => {
    if (!corriendo) return;
    void leerAvance();
    const id = setInterval(() => void leerAvance(), 15000);
    return () => clearInterval(id);
  }, [corriendo, leerAvance]);

  const lanzar = () => {
    let script: string;
    try {
      script = lanzarRealScript({ serie, persona: quien, carpeta: RUNS_DEBIAN, apk: apk.trim(), appId: APP_ID_PYROHORNS, cuentaEnv: slotEnv('claude', cuentaClaude) });
    } catch (e) {
      return Alert.alert('Probador', e instanceof Error ? e.message : String(e));
    }
    setCorriendo(true);
    setInforme([]);
    setAviso('Probando…');
    void runJob(script, share, 'Probador en un equipo real', undefined, (c) => (parar.current = c), { route: '/probador-real' })
      .then((r) => setAviso(motivoDeSalida(r.output) ?? (/TERMIN/.test(r.output) ? 'La prueba terminó.' : 'La prueba se detuvo.')))
      .catch((e) => setAviso(e instanceof Error ? e.message : String(e)))
      .finally(() => {
        setCorriendo(false);
        void leerAvance();
        void leerInforme();
      });
  };

  const detener = () => {
    parar.current?.();
    void correr(pararRealScript(), 10).catch(() => '');
  };

  const enviarAlTaller = (soloBloquean: boolean) => {
    const lista = informe.flatMap((i) => i.hallazgos.map((h) => ({ ...h, persona: i.persona })));
    const grupos = hallazgosParaEnviar(lista, [], soloBloquean);
    if (!grupos.length) return Alert.alert('Probador', 'No hay hallazgos para enviar.');
    void Clipboard.setStringAsync(mensajeVariosParaTaller(grupos)).then(() => Alert.notice('Copiado', 'Pégalo en el chat del Taller.'));
  };

  const entrada = { borderWidth: 1, borderColor: pal.line, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, color: pal.ink, fontFamily: fonts.mono } as const;
  const workspace = linuxState('debian').workspace;

  if (Platform.OS === 'web') {
    return (
      <Screen>
        <BackHeader title="Probador en un equipo real" />
        <View style={{ padding: 16 }}>
          <T tone="muted">Necesita un Debian o un Linux con adb. En Windows, por ahora, lánzalo desde el teléfono.</T>
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <BackHeader title="Probador en un equipo real" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <Glass raised style={{ borderRadius: 22, padding: 14, gap: 8 }}>
          <T weight="semibold">1 · Preparar</T>
          <T size={13} tone="muted">Instala adb y deja el agente listo. Se hace una vez.</T>
          <Pill label={listo ? 'Preparar de nuevo' : 'Preparar'} primary={!listo} disabled={ocupado} onPress={() => void preparar()} />
        </Glass>

        <Glass raised style={{ borderRadius: 22, padding: 14, gap: 8 }}>
          <T weight="semibold">2 · Conectar el otro equipo</T>
          <T size={13} tone="muted">En el otro equipo: Ajustes → Opciones de desarrollador → Depuración inalámbrica. Los dos en la misma red Wi-Fi.</T>
          <TextInput value={dirPar} onChangeText={setDirPar} placeholder="Vincular: 192.168.1.45:37215" placeholderTextColor={pal.muted} autoCapitalize="none" autoCorrect={false} style={entrada} />
          <TextInput value={codigo} onChangeText={setCodigo} placeholder="Código de 6 números" placeholderTextColor={pal.muted} keyboardType="number-pad" maxLength={6} style={entrada} />
          <Pill label="Vincular" small disabled={ocupado || !dirPar || !codigo} onPress={() => { try { void conAdb(emparejarScript(dirPar, codigo), 'Vinculado.'); } catch (e) { Alert.alert('Vincular', e instanceof Error ? e.message : String(e)); } }} />
          <TextInput value={dirCon} onChangeText={setDirCon} placeholder="Conectar: 192.168.1.45:40123" placeholderTextColor={pal.muted} autoCapitalize="none" autoCorrect={false} style={entrada} />
          <Pill label="Conectar" small disabled={ocupado || !dirCon} onPress={() => { try { void conAdb(conectarScript(dirCon), 'Conectado.'); } catch (e) { Alert.alert('Conectar', e instanceof Error ? e.message : String(e)); } }} />
          {equipos.length === 0 ? <T size={12} tone="muted">Aún no hay equipos.</T> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {equipos.map((e) => (
              <Chip key={e.serie} label={`${e.estado === 'device' ? '🟢' : '⚪'} ${e.modelo || e.serie}${e.wifi ? ' · Wi-Fi' : ''}`} soft={serie !== e.serie} onPress={() => e.estado === 'device' && setSerie(e.serie)} />
            ))}
          </View>
          <Pill label="Buscar equipos" small disabled={ocupado} onPress={() => void mirar()} />
        </Glass>

        <Glass raised style={{ borderRadius: 22, padding: 14, gap: 8 }}>
          <T weight="semibold">3 · Quién prueba</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {[...ESPECIALISTAS.map((e) => e.id), ...PERSONAS.map((p) => p.id)].map((id) => (
              <Chip key={id} label={`${id === IMPLACABLE ? '☠️ ' : ''}${personaDe(id)?.nombre ?? id}`} soft={quien !== id} onPress={() => setQuien(id)} />
            ))}
          </View>
          <T size={12} tone="muted">{`Hasta ${turnosDe(quien)} acciones${quien === IMPLACABLE ? ': tarda cerca de 2 horas' : ''}. Usa tu cuenta ${cuentaClaude === 'app' ? '1' : '2'} de Claude Code.`}</T>
          <SectionLabel>APK a instalar (opcional)</SectionLabel>
          <TextInput value={apk} onChangeText={setApk} placeholder="/workspace/…/PyroHorns.apk" placeholderTextColor={pal.muted} autoCapitalize="none" autoCorrect={false} style={entrada} />
          <Pill label={corriendo ? 'Probando…' : '▶ Empezar la prueba'} primary disabled={!listo || !serie || corriendo} onPress={lanzar} />
          {!listo ? <T size={12} tone="muted">Primero prepara (paso 1).</T> : null}
        </Glass>

        {aviso ? <T size={13} tone="muted">{aviso}</T> : null}

        {avance ? (
          <Glass raised style={{ borderRadius: 22, padding: 14, gap: 8 }}>
            <T weight="semibold">En vivo</T>
            <T size={13}>{`${avance.capturas} capturas · ${avance.hechos} zonas vistas · ${avance.abiertos} por ver${avance.terminado ? ' · terminó' : ''}`}</T>
            {avance.ultima ? <Image source={{ uri: fileUri(rutaEnTelefono(avance.ultima, workspace) ?? avance.ultima) }} style={{ width: '100%', height: 320, borderRadius: 14 }} resizeMode="contain" /> : null}
            {corriendo ? <Pill label="Parar" danger small onPress={detener} /> : <Pill label="Leer el informe" small onPress={() => void leerInforme()} />}
          </Glass>
        ) : null}

        {informe.length ? (
          <Glass raised style={{ borderRadius: 22, padding: 14, gap: 8 }}>
            <T weight="semibold">Hallazgos</T>
            {informe.flatMap((i) => i.hallazgos.map((h) => (
              <T key={`${i.persona}-${claveHallazgo({ ...h, persona: i.persona })}`} size={13}>{`• [${h.gravedad}] ${h.titulo}${h.pantalla ? ` (${h.pantalla})` : ''}`}</T>
            )))}
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Pill label="🛠 Bloquean" small onPress={() => enviarAlTaller(true)} />
              <Pill label="🛠 Todos" small onPress={() => enviarAlTaller(false)} />
            </View>
          </Glass>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
