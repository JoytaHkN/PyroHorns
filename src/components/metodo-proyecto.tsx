/**
 * «Método de proyecto» (P109) en el Taller: la franja de fases sobre el chat, el panel del proyecto (interruptor, empezar,
 * archivos y Spec Kit real) y los ajustes globales («Cuándo se usa» y «Paradas»). Lo distingue de la «Metodología» (🧭, mapa,
 * Understand y proxy para todos los agentes) el icono 📐 y que va de crear algo nuevo por fases.
 */
import { linuxState, terminalPaste } from '@pyrohorns/llama/src/terminal';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { Switch } from 'heroui-native';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Chips } from '@/components/chips';
import { Chip } from '@/components/premium';
import { T } from '@/components/text';
import {
  CUANDO_OPCIONES,
  FASE_NOMBRE,
  FASES,
  AGENTES_DE_FASE,
  PARADAS_OPCIONES,
  SPEC_KIT_VERSION,
  actua,
  pista,
  rutas,
  specKitComando,
  textoAvance,
  volver,
  type Cuando,
  type Paradas,
} from '@/lib/metodo-proyecto';
import { vistaPreviaDe } from '@/lib/bloques-chat';
import { AGENT_NAME } from '@/store/agent';
import { existeEnProyecto, metodoAccion, metodoActivo, useMetodo } from '@/store/metodo-proyecto';
import { usePalette } from '@/theme/use-palette';

/** Ajustes globales: valen para todos los proyectos. */
export function MetodoOpciones() {
  const config = useMetodo((s) => s.config);
  const setConfig = useMetodo((s) => s.setConfig);
  return (
    <View style={{ gap: 8 }}>
      <T weight="semibold">Cuándo se usa</T>
      <Chips values={CUANDO_OPCIONES} value={config.cuando} onPick={(cuando: Cuando) => setConfig({ cuando })} />
      <T size={11} tone="muted">{CUANDO_OPCIONES.find((c) => c.id === config.cuando)?.hint}</T>
      <T weight="semibold">Paradas</T>
      <Chips values={PARADAS_OPCIONES} value={config.paradas} onPick={(paradas: Paradas) => setConfig({ paradas })} />
      <T size={11} tone="muted">{PARADAS_OPCIONES.find((p) => p.id === config.paradas)?.hint}</T>
      <T weight="semibold">Un agente por fase</T>
      <T size={11} tone="muted">Al entrar en cada fase el proyecto cambia a ese agente. «Sin cambiar» deja el que tenga el proyecto.</T>
      {FASES.map((f) => (
        <View key={f} style={{ gap: 4 }}>
          <T size={12}>{FASE_NOMBRE[f]}</T>
          <Chips
            values={[{ id: '', label: 'Sin cambiar' }, ...AGENTES_DE_FASE.map((a) => ({ id: a as string, label: AGENT_NAME[a] }))]}
            value={config.porFase[f] ?? ''}
            onPick={(a: string) => setConfig({ porFase: { ...config.porFase, [f]: a || undefined } })}
          />
        </View>
      ))}
    </View>
  );
}

/**
 * Franja sobre el chat con el método en curso: las fases, el avance «3/12 tareas» y los botones. `onSend` manda el texto de la
 * app (va con la instrucción de la fase nueva); `onOpen` abre el panel del método.
 */
export function MetodoFranja({ path, busy, onSend, onOpen }: { path: string; busy: boolean; onSend: (text: string) => void; onOpen: () => void }) {
  const pal = usePalette();
  const metodo = useMetodo((s) => metodoActivo(s, path));
  const paradas = useMetodo((s) => s.config.paradas);
  const avance = useMetodo((s) => s.avance[path] ?? null);
  const terminar = useMetodo((s) => s.terminar);
  // El agente marca las casillas mientras trabaja: se vuelve a leer al abrir y al terminar cada turno.
  useEffect(() => {
    if (metodo && !busy) useMetodo.getState().leerAvance(path);
  }, [busy, path, metodo?.fase, metodo?.carpeta]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!metodo) return null;
  const fase = metodo.fase;
  // La maqueta del Plan (vista-previa.html, junto a spec y plan): se puede ver desde el Plan en adelante.
  const maqueta = fase !== 'idea' && fase !== 'aclarar' && !busy && existeEnProyecto(path, vistaPreviaDe(metodo.carpeta)) ? vistaPreviaDe(metodo.carpeta) : null;
  const run = (accion: 'aprobar' | 'volver' | 'saltar') => {
    const text = metodoAccion(path, accion);
    if (text) onSend(text);
  };
  const steps = FASES.map((f, i) => {
    const at = fase === 'hecho' ? FASES.length : FASES.indexOf(fase);
    return { f, done: i < at, now: i === at };
  });
  return (
    <View style={{ paddingHorizontal: 10, paddingBottom: 6 }}>
      <Glass style={{ borderRadius: 16, paddingHorizontal: 12, paddingVertical: 9, gap: 6 }}>
        <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`Método de proyecto, fase ${FASE_NOMBRE[fase]}. Abrir el panel del método`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <T size={14}>📐</T>
          <T size={12} weight="semibold" numberOfLines={1} style={{ flex: 1 }}>{`Método · ${metodo.carpeta.replace(/^specs\//, '')}`}</T>
          {textoAvance(avance) ? <T size={12} weight="semibold">{textoAvance(avance)}</T> : null}
          <T size={12} tone="muted">⋯</T>
        </Pressable>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 }} accessibilityLabel={`Fases: ${steps.map((s) => `${FASE_NOMBRE[s.f]}${s.done ? ' hecha' : s.now ? ' en curso' : ''}`).join(', ')}`}>
          {steps.map((s, i) => (
            <View key={s.f} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View style={{ borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: s.now ? pal.surface2 : 'transparent', borderWidth: 1, borderColor: s.now ? pal.ink : pal.line }}>
                <T size={11} weight={s.now ? 'semibold' : 'regular'} tone={s.now ? undefined : 'muted'}>{`${s.done ? '✓ ' : ''}${FASE_NOMBRE[s.f]}`}</T>
              </View>
              {i < steps.length - 1 ? <T size={10} tone="muted">›</T> : null}
            </View>
          ))}
        </View>
        <T size={11} tone="muted">{busy ? 'El agente está trabajando en esta fase…' : pista(fase, paradas, avance, fase === 'idea' ? existeEnProyecto(path, rutas(metodo.carpeta).spec) : null)}</T>
        {busy ? null : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {fase === 'hecho' ? (
              <Chip label="Cerrar el método" onPress={() => terminar(path)} />
            ) : (
              <>
                <Chip label={fase === 'hacer' ? 'Seguir con las tareas' : 'Aprobar y seguir'} onPress={() => run('aprobar')} />
                {volver(fase) ? <Chip label="Volver" soft onPress={() => run('volver')} /> : null}
                {fase !== 'hacer' && fase !== 'tareas' ? <Chip label="Saltar al código" soft onPress={() => run('saltar')} /> : null}
                {maqueta ? <Chip label="👁 Vista previa" soft onPress={() => router.push({ pathname: '/vista-previa', params: { path, file: maqueta } })} /> : null}
              </>
            )}
          </View>
        )}
      </Glass>
    </View>
  );
}

/** Deja escrito en la terminal de Debian (sin Intro) el comando que instala Spec Kit y lo inicia en el proyecto. */
function instalarSpecKit(path: string, agente: string, close: () => void) {
  const cmd = specKitComando(path, agente);
  const state = linuxState('debian');
  if (!state.supported) {
    void Clipboard.setStringAsync(cmd).then(
      () => Alert.alert('Comando copiado', 'Pégalo en una terminal con Python.'),
      () => Alert.alert('No se pudo copiar', cmd),
    );
    return;
  }
  if (!state.installed) {
    Alert.alert('Falta Debian', 'Spec Kit se instala en el Linux de la app. Se instala desde la Terminal.', [
      { text: 'Ahora no', style: 'cancel' },
      { text: 'Ir a la Terminal', onPress: () => (close(), router.push('/terminal/debian')) },
    ]);
    return;
  }
  // Queda escrito sin Intro: se revisa y se ejecuta a mano (como «Conectar» de Bandit).
  terminalPaste(cmd);
  close();
  router.push('/terminal/debian');
}

/** Panel del método en un proyecto: estado, interruptor, empezar, archivos, ajustes y Spec Kit real. */
export function MetodoPanel({ path, agente, onClose }: { path: string; agente: string; onClose: () => void }) {
  const config = useMetodo((s) => s.config);
  const proyecto = useMetodo((s) => s.proyectos[path]);
  const metodo = useMetodo((s) => metodoActivo(s, path));
  const avance = useMetodo((s) => s.avance[path] ?? null);
  const { setActivo, armar, terminar } = useMetodo.getState();
  const puede = actua(config.cuando, proyecto?.activo);
  const r = metodo ? rutas(metodo.carpeta) : null;
  return (
    <View style={{ gap: 10 }}>
      <T size={17} weight="bold">📐 Método de proyecto</T>
      <T size={12} tone="muted">
        Para crear algo nuevo por fases: Idea → Aclarar → Plan → Tareas → Hacer. El agente escribe la especificación, el plan y las tareas en español dentro del proyecto (las mismas carpetas que Spec Kit) y la app lleva la fase. No es la «Metodología» (🧭), que prepara el mapa y las herramientas de todos los agentes.
      </T>
      {config.cuando === 'donde-active' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <T weight="semibold" style={{ flex: 1 }}>Usar en este proyecto</T>
          <Switch isSelected={!!proyecto?.activo} onSelectedChange={(on: boolean) => setActivo(path, on)} />
        </View>
      ) : null}
      {metodo && r ? (
        <>
          <T weight="semibold">{`En curso: ${FASE_NOMBRE[metodo.fase]}${textoAvance(avance) ? ` · ${textoAvance(avance)}` : ''}`}</T>
          <T size={12} tone="muted" selectable>{[r.spec, r.plan, r.tareas, r.constitucion].join('\n')}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            <Chip label="Ver archivos" soft onPress={() => (onClose(), router.push({ pathname: '/proyecto-archivos', params: { path, name: path.split('/').filter(Boolean).pop() ?? '' } }))} />
            <Chip label="Dejar el método" soft onPress={() => terminar(path)} />
          </View>
          <T size={11} tone="muted">«Dejar el método» solo deja de guiar: los archivos quedan en el proyecto.</T>
        </>
      ) : puede ? (
        <>
          <T size={12} tone="muted">{proyecto?.armado ? 'Tu próximo mensaje empieza un método nuevo.' : 'No hay ningún método en curso en este proyecto.'}</T>
          <Chip label={proyecto?.armado ? 'No empezar' : 'Empezar con mi próximo mensaje'} soft={!!proyecto?.armado} onPress={() => armar(path, !proyecto?.armado)} />
        </>
      ) : (
        <T size={12} tone="muted">{config.cuando === 'apagado' ? 'Está apagado: actívalo en «Cuándo se usa».' : 'Enciende «Usar en este proyecto» para que guíe aquí.'}</T>
      )}
      <MetodoOpciones />
      <T weight="semibold">Spec Kit real (opcional)</T>
      <T size={11} tone="muted">
        {`Deja escrito en la terminal, sin ejecutarlo, el comando que instala Spec Kit ${SPEC_KIT_VERSION} de GitHub (≈ 1 min y 87 MB la primera vez) y lo inicia en este proyecto para el agente elegido. Añade unos 30 archivos en inglés y sus comandos con barra; el método de la app no los necesita.`}
      </T>
      <Chip label="Instalar Spec Kit real" soft onPress={() => instalarSpecKit(path, agente, onClose)} />
    </View>
  );
}
