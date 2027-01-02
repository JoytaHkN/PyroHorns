/**
 * Agente, acceso y modelo del Taller: lo mismo antes de entrar al proyecto y dentro del chat. Los proveedores y modelos van
 * en lista, una fila cada uno (antes eran decenas de botones sueltos que no dejaban llegar al modelo).
 */
import { dshModelOptions } from '@/lib/dsh-route';
import { localModelIds, useModelServers } from '@/store/model-servers';
import { hasAllFilesAccess } from '@pyrohorns/llama';
import { cliInstalled } from '@pyrohorns/llama/src/terminal';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { AGENTS_CLI } from '@/data/agent-clis';
import { CLOUD_COMPANIES } from '@/data/cloud-catalog';
import { CLOUD_MODELS, estimateRamGiB, contextTokens } from '@/data/models';
import { phoneAgentModels } from '@/lib/local-agent-engine';
import { getCloudKey } from '@/lib/cloud';
import { refreshOpenCodeModels } from '@/lib/opencode-local';
import { describirModelo } from '@/lib/model-purpose';
import { ACCESS, EFFORT_LABEL, EFFORTS, MODELS, PROMPT_MAX, PROMPT_PRESETS, type WorkshopOptions } from '@/lib/workshop';
import { ACCOUNT_RELIEF_AGENTS, AGENT_RELIEF_DEFAULTS, EARLY_STEPS, RELIEF_AGENTS } from '@/lib/smo/agent-relief';
import { AGENT_QUOTA_PROVIDER } from '@/lib/smo/transfer';
import { resetText } from '@/lib/claude-usage';
import { useAgentCupo } from '@/store/agent-cupo';
import { AGENT_NAME, useAgent } from '@/store/agent';
import { useSmoConfig } from '@/store/smo-config';
import { Switch } from 'heroui-native';
import { useClaude } from '@/store/claude';
import { useLocalAgents } from '@/store/local-agents';
import { useSettings, workshopOf } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';
import { Chips } from './chips';
import { CuentaSelector } from './cuenta-selector';
import { cuentaDe, cupoKey, dualOfAgent, otraCuenta, SLOT_LABEL } from '@/lib/cuentas-dobles';
import { ModelGroupPicker } from './model-group-picker';
import { Chip } from './premium';
import { useWorkshopRelief } from './relief-button';
import { T } from './text';

interface Choice {
  id: string;
  label: string;
  description?: string;
  hint?: string;
  /** Para el desplegable por grupos (P072): proveedor del modelo (hoy, solo OpenCode). */
  group?: string;
  groupKey?: string;
}

const SHOWN = 30;

/** Lista de opciones con buscador cuando son muchas. */
function Rows({ values, value, onPick }: { values: Choice[]; value: string; onPick: (id: string) => void }) {
  const pal = usePalette();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const found = values.filter((v) => !q || `${v.label} ${v.description ?? ''} ${v.hint ?? ''} ${v.id}`.toLowerCase().includes(q));
  const shown = found.slice(0, SHOWN);
  return (
    <View style={{ borderRadius: 16, borderWidth: 1, borderColor: pal.line, overflow: 'hidden' }}>
      {values.length > 8 ? (
        <TextInput value={query} onChangeText={setQuery} placeholder="Buscar" placeholderTextColor={pal.muted} autoCapitalize="none" autoCorrect={false} accessibilityLabel="Buscar en la lista" style={{ color: pal.text, paddingHorizontal: 14, paddingVertical: 9, borderBottomWidth: 1, borderColor: pal.line }} />
      ) : null}
      {shown.map((v) => (
        <Pressable hitSlop={8} key={v.id} onPress={() => onPick(v.id)} accessibilityRole="radio" accessibilityState={{ checked: v.id === value }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 11, backgroundColor: v.id === value ? pal.surface2 : 'transparent' }}>
          <View style={{ flex: 1 }}>
            <T size={14} weight={v.id === value ? 'semibold' : 'regular'}>{v.label}</T>
            {v.description ? <T size={11} tone="muted" numberOfLines={2}>{v.description}</T> : null}
            {v.hint ? <T size={v.description ? 9 : 11} tone="muted" numberOfLines={1}>{v.hint}</T> : null}
          </View>
          {v.id === value ? <T size={15}>✓</T> : null}
        </Pressable>
      ))}
      {found.length > shown.length ? <T size={11} tone="muted" style={{ padding: 10 }}>{`Hay ${found.length - shown.length} más: usa el buscador.`}</T> : null}
      {!found.length ? <T size={12} tone="muted" style={{ padding: 12 }}>Nada que mostrar.</T> : null}
    </View>
  );
}

/** Los modelos del agente elegido. */
export function useModelChoices(options: WorkshopOptions): Choice[] {
  const claude = useClaude((s) => s.models);
  const openCode = useLocalAgents((s) => s.openCode);
  const agy = useLocalAgents((s) => s.agy);
  useModelServers((s) => s.running); // vuelve a pintar cuando se enciende o apaga un servidor local
  const codex = useLocalAgents((s) => s.codex);
  const agent = options.agent ?? 'claude';
  if (agent === 'claude') {
    const models = claude.length ? claude.map((m) => ({ id: m.value, label: m.name, hint: m.hint })) : MODELS.map((m) => ({ id: m, label: m }));
    return [
      { id: '', label: 'El de Claude Code', description: describirModelo({ id: 'claude-code:plan', name: 'Claude Code · el de tu plan' }, 'claude-code') },
      ...models.map((m) => ({ ...m, description: describirModelo({ id: m.id, name: m.label }, 'claude-code') })),
    ];
  }
  if (agent === 'local') return options.localWhere === 'pc' ? [] : phoneAgentModels().map((m) => ({
    id: m.id,
    label: m.name,
    description: describirModelo(m, 'phone'),
    hint: `${m.tools ? 'plantilla con herramientas · ' : ''}≈ ${estimateRamGiB(m, contextTokens(m, false, false)).toFixed(1)} GiB de RAM`,
  }));
  if (agent === 'agy') return agy.map((m) => ({ id: m.id, label: m.name, hint: m.technical, description: describirModelo(m, 'antigravity') }));
  if (agent === 'opencode') return openCode.map((m) => ({ id: m.id, label: m.name, hint: m.technical, description: describirModelo(m, 'opencode'), group: m.providerName ?? m.providerId ?? 'OpenCode', groupKey: m.providerId }));
  if (agent === 'dsh') return [
    ...localModelIds().map((m) => ({ ...m, description: describirModelo({ id: m.id, name: m.label, technical: m.id }, 'dsh') })),
    ...dshModelOptions().map((m) => ({ ...m, description: describirModelo({ id: m.id, name: m.label, technical: m.id }, 'dsh') })),
  ];
  if (agent === 'cloud') return CLOUD_MODELS.filter((m) => m.cloud?.provider === options.cloudProvider).map((m) => ({
    id: m.cloud!.apiModel,
    label: m.name,
    description: describirModelo(m, 'cloud'),
    hint: m.cloud!.apiModel,
  }));
  return codex.map((m) => ({ id: m.id, label: m.name, hint: m.technical, description: describirModelo(m, 'codex') }));
}

/** Cambiar de proveedor: los que ya tienen clave (o no la piden) van primero. */
function Providers({ value, onPick }: { value: string; onPick: (id: string) => void }) {
  const [withKey, setWithKey] = useState<string[]>([]);
  const [open, setOpen] = useState(!value);
  useEffect(() => {
    void Promise.all(CLOUD_COMPANIES.map(async (c) => ((await getCloudKey(c.id).catch(() => null)) ? c.id : null))).then((ids) => setWithKey(ids.filter((id): id is (typeof CLOUD_COMPANIES)[number]['id'] => !!id)));
  }, []);
  const ready = (c: (typeof CLOUD_COMPANIES)[number]) => (withKey.includes(c.id) ? 0 : c.keyless ? 1 : 2);
  const values = [...CLOUD_COMPANIES]
    .sort((a, b) => ready(a) - ready(b))
    .map((c) => ({ id: c.id as string, label: c.name, hint: ready(c) === 0 ? 'Con tu clave' : ready(c) === 1 ? 'No pide clave' : 'Falta la clave' }));
  const chosen = values.find((v) => v.id === value);
  if (!open && chosen)
    return (
      <Rows values={[{ ...chosen, hint: `${chosen.hint} · toca para cambiar` }]} value={value} onPick={() => setOpen(true)} />
    );
  return <Rows values={values} value={value} onPick={(id) => (onPick(id), setOpen(false))} />;
}

/** Cómo le llega el prompt del sistema a cada agente. */
const PROMPT_HOW: Record<NonNullable<WorkshopOptions['agent']>, string> = {
  claude: 'Se suma al prompt de Claude Code (--append-system-prompt); al cambiarlo, la conversación se reabre y sigue donde iba.',
  codex: 'Va como instrucciones del hilo de Codex; si lo cambias con una conversación abierta, se envía delante de tus mensajes.',
  opencode: 'OpenCode no tiene esta opción: se envía delante de cada mensaje tuyo (en el chat ves solo tu texto).',
  agy: 'Antigravity no tiene esta opción: se envía delante de cada mensaje tuyo (en el chat ves solo tu texto).',
  dsh: 'DeepSeek Harness no tiene esta opción: se envía delante de cada mensaje tuyo (en el chat ves solo tu texto).',
  cloud: 'Se suma al final de las reglas del agente de la Nube.',
  local: 'Se suma al final de las reglas del Agente local (en modelos pequeños, cuanto más corto, mejor).',
};

/**
 * Relevo entre agentes (P104): si el agente elegido agota su cupo, su crédito o su límite de peticiones, otro sigue con el pedido.
 * Se toca un agente para sumarlo al final de la lista o quitarlo; el número es su turno. Con los que publican su uso (Claude Code y
 * Codex), el cambio puede ser antes de agotarse; Antigravity no lo publica: con él solo se cambia al recibir su aviso.
 */
/**
 * Salto de agente a mano (pedido del 2026-12-30): aquí, junto al relevo, en vez de un botón fijo sobre el chat. Pasa el pedido y lo
 * hecho al siguiente agente listo (máximo 3 por pedido); el botón flotante se puede volver a encender.
 */
function JumpNow({ path }: { path: string }) {
  const relief = useWorkshopRelief(path);
  const floating = useSettings((s) => s.jumpFloating);
  const [said, setSaid] = useState<string | null>(null);
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <Chip
          label={relief.hops > 0 ? `⇄ Saltar de agente ahora · ${relief.hops}/3` : '⇄ Saltar de agente ahora'}
          soft={!relief.available}
          onPress={() => {
            const res = relief.jump();
            setSaid(res.available ? 'Saltando: el siguiente agente listo sigue con el pedido y lo hecho.' : (res.reason ?? 'El salto aún no está disponible.'));
          }}
        />
      </View>
      <T size={11} tone="muted">{said ?? (relief.available ? 'Pasa el pedido y lo hecho al siguiente agente listo de la lista, sin esperar a que este llegue a su límite.' : relief.reason ?? '')}</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <T style={{ flex: 1 }}>Botón flotante en el chat</T>
        <Switch isSelected={floating} onSelectedChange={(v: boolean) => useSettings.getState().setJumpFloating(v)} />
      </View>
    </>
  );
}

function ReliefOptions({ agent, path }: { agent: NonNullable<WorkshopOptions['agent']>; path?: string | undefined }) {
  const relief = useSmoConfig((s) => s.agentRelief);
  const set = useSmoConfig((s) => s.updateAgentRelief);
  const cupo = useAgentCupo((s) => s.until);
  const forget = useAgentCupo((s) => s.forget);
  const name = AGENT_NAME[agent];
  // Lo agotado es de cada cuenta (spec 002, D): se mira el de la cuenta elegida.
  const dual = dualOfAgent(agent);
  const cuenta = useSettings((s) => (dual ? cuentaDe(s.cuentaAgente, dual) : null));
  const base = AGENT_QUOTA_PROVIDER[agent];
  const key = base && cuenta ? cupoKey(base, cuenta) : base;
  const until = key ? cupo[key] : undefined;
  const now = Date.now();
  const toggle = (a: (typeof RELIEF_AGENTS)[number]) =>
    set({ order: relief.order.includes(a) ? relief.order.filter((x) => x !== a) : [...relief.order, a] });
  return (
    <>
      {path ? <JumpNow path={path} /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <T weight="semibold" style={{ flex: 1 }}>{`Si ${name} llega a su límite, seguir con otro agente`}</T>
        <Switch isSelected={relief.enabled} onSelectedChange={(enabled: boolean) => set({ enabled })} />
      </View>
      {relief.enabled ? (
        <>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {/* P116: los elegidos van primero y en su orden (1, 2, 3…); los demás, después. */}
            {[...RELIEF_AGENTS].sort((x, y) => (relief.order.includes(x) ? relief.order.indexOf(x) : 99) - (relief.order.includes(y) ? relief.order.indexOf(y) : 99)).map((a) => {
              const at = relief.order.indexOf(a);
              return <Chip key={a} label={at >= 0 ? `${at + 1} · ${AGENT_NAME[a]}` : `+ ${AGENT_NAME[a]}`} soft={at < 0} onPress={() => toggle(a)} />;
            })}
            {relief.order.join() !== AGENT_RELIEF_DEFAULTS.order.join() ? <Chip label="Restablecer" soft onPress={() => set({ order: [...AGENT_RELIEF_DEFAULTS.order] })} /> : null}
          </View>
          <T size={11} tone="muted">
            {relief.order.length
              ? `Sigue el primero de la lista que esté listo (nunca uno que ya chocó con ese pedido), con sus propios permisos y el pedido pendiente. Los gratis o de tu suscripción entran solos; los de pago, solo con una autorización vigente. No vuelve solo a ${name}: cámbialo en el selector cuando quieras.`
              : 'Sin agentes en la lista: al agotarse el cupo se espera a que vuelva, como antes.'}
          </T>
          {ACCOUNT_RELIEF_AGENTS.includes(agent) && cuenta ? (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <T weight="semibold" style={{ flex: 1 }}>{`Antes, seguir con la ${SLOT_LABEL[otraCuenta(cuenta)]} de ${name}`}</T>
                <Switch isSelected={relief.cuentas !== false} onSelectedChange={(cuentas: boolean) => set({ cuentas })} />
              </View>
              <T size={11} tone="muted">
                {relief.cuentas !== false
                  ? `Si la ${SLOT_LABEL[cuenta]} se agota y la ${SLOT_LABEL[otraCuenta(cuenta)]} tiene sesión y cupo, sigue ${name} con ella (mismo agente${agent === 'agy' ? '; Antigravity empieza otra conversación con el pedido y lo hecho' : ', misma conversación'}). Solo si las dos se agotan pasa al siguiente de la lista.`
                  : `Al agotarse la ${SLOT_LABEL[cuenta]}, pasa directo al siguiente agente de la lista.`}
              </T>
            </>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <T weight="semibold" style={{ flex: 1 }}>Cambiar antes de agotarse</T>
            <Switch isSelected={relief.early} onSelectedChange={(early: boolean) => set({ early })} />
          </View>
          {relief.early ? <Chips values={EARLY_STEPS.map((p) => ({ id: String(p), label: `${p} %` }))} value={String(relief.earlyAt)} onPick={(p) => set({ earlyAt: Number(p) })} /> : null}
          <T size={11} tone="muted">
            {relief.early
              ? `Claude Code y Codex dicen cuánto cupo llevan: al pasar del ${relief.earlyAt} %, termina el turno en curso y tu siguiente mensaje ya va al relevo. Antigravity y los demás no lo dicen: con ellos se cambia en cuanto avisan que se agotó.`
              : 'Se cambia cuando el agente avisa que se agotó. Si ya consta agotado, tu mensaje va directo al relevo.'}
          </T>
          {until && until > now ? (
            <>
              <T size={12}>{`${name}${cuenta ? ` (${SLOT_LABEL[cuenta]})` : ''} consta sin cupo. ${resetText(Math.floor(until / 1000), now)}. Mientras, tus mensajes van directo al relevo.`}</T>
              <Chip label={`Intentar igual con ${name}`} soft onPress={() => key && forget(key)} />
            </>
          ) : null}
        </>
      ) : (
        <T size={11} tone="muted">Al agotarse el cupo, se espera a que vuelva (con Claude Code puedes autorizar que siga solo).</T>
      )}
    </>
  );
}

/** «Prompt del sistema», como en and-code: ninguno, uno de los propios o un texto tuyo. */
function SystemPrompt({ options, change }: { options: WorkshopOptions; change: (patch: Partial<WorkshopOptions>) => void }) {
  const pal = usePalette();
  const [draft, setDraft] = useState(options.promptCustom ?? '');
  useEffect(() => setDraft(options.promptCustom ?? ''), [options.promptCustom]);
  const chosen = PROMPT_PRESETS.find((p) => p.id === options.prompt);
  const commit = () => {
    const text = draft.trim().slice(0, PROMPT_MAX);
    if (text !== (options.promptCustom ?? '')) change({ promptCustom: text || undefined });
  };
  return (
    <>
      <T weight="semibold">Prompt del sistema</T>
      <Rows
        values={[{ id: '', label: 'Ninguno (predeterminado del agente)' }, ...PROMPT_PRESETS.map((p) => ({ id: p.id, label: p.label }))]}
        value={options.prompt ?? ''}
        onPick={(id) => change({ prompt: (id || undefined) as WorkshopOptions['prompt'] })}
      />
      {options.prompt === 'custom' ? (
        <>
          <TextInput
            value={draft}
            onChangeText={(t) => setDraft(t.slice(0, PROMPT_MAX))}
            onBlur={commit}
            onEndEditing={commit}
            multiline
            placeholder="Escribe cómo quieres que trabaje el agente"
            placeholderTextColor={pal.muted}
            accessibilityLabel="Prompt del sistema personalizado"
            style={{ color: pal.text, minHeight: 96, maxHeight: 220, textAlignVertical: 'top', padding: 12, borderRadius: 16, borderWidth: 1, borderColor: pal.line }}
          />
          <T size={11} tone="muted">{`${draft.length}/${PROMPT_MAX} · se guarda al salir del cuadro${draft.trim() ? '' : ' · vacío equivale a «Ninguno»'}`}</T>
        </>
      ) : chosen?.text ? (
        <T size={12} tone="muted" selectable>{chosen.text}</T>
      ) : null}
      {options.prompt ? <T size={11} tone="muted">{PROMPT_HOW[options.agent ?? 'claude']}</T> : null}
    </>
  );
}

/** `path`: el proyecto abierto (en el chat del Taller), para ofrecer el salto de agente a mano. */
export function AgentOptions({ change, path }: { change: (patch: Partial<WorkshopOptions>) => void; path?: string | undefined }) {
  const options = useSettings((s) => workshopOf(s, path));
  const share = useSettings((s) => s.modelAccess) === 'all' && hasAllFilesAccess();
  const agent = options.agent ?? 'claude';
  const models = useModelChoices(options);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const openCodeReady = agent === 'opencode' && cliInstalled('opencode');
  const chosenDual = dualOfAgent(agent, options.cloudProvider);
  const chosenSlot = useSettings((s) => (chosenDual ? cuentaDe(s.cuentaAgente, chosenDual) : 'app'));

  const loadOpenCode = () => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    void refreshOpenCodeModels()
      .then((list) => setProblem(list.length ? null : 'OpenCode arrancó pero no ofreció modelos. Espera un momento y vuelve a actualizar.'))
      .catch((e: unknown) => setProblem(e instanceof Error ? e.message : 'No se pudo encender OpenCode.'))
      .finally(() => setBusy(false));
  };
  useEffect(() => {
    // Codex solo puede decir sus modelos con su servidor: se piden al abrir sus opciones.
    if (agent === 'codex') useAgent.getState().codexModels(share);
    if (openCodeReady && !useLocalAgents.getState().openCode.length) loadOpenCode();
  }, [agent]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={{ gap: 10 }}>
      <T weight="semibold">Agente</T>
      <Chips values={[...AGENTS_CLI, { id: 'dsh', label: '🐋 DeepSeek Harness' }, { id: 'cloud', label: '☁️ Nube (API)' }, { id: 'local', label: '🧠 Agente local' }].map((a) => (a.id === agent && chosenDual ? { ...a, label: `${a.label} · ${SLOT_LABEL[chosenSlot]}` } : a))} value={agent} onPick={(id) => change({ agent: id as WorkshopOptions['agent'], model: undefined })} />
      {/* Spec 002 (A): la cuenta se escoge con el agente, justo debajo (Cuenta 1 o Cuenta 2, con su estado). */}
      {chosenDual ? <CuentaSelector service={chosenDual} /> : null}
      <T weight="semibold">Nivel de acceso</T>
      <Chips values={ACCESS} value={options.access} onPick={(access) => change({ access })} />
      <T size={11} tone="muted">
        {agent === 'claude'
          ? 'En «Solo plan» no toca archivos; en «Preguntar» pide permiso desde las tarjetas del chat.'
          : agent === 'dsh'
            ? 'Solo «Solo plan» (lee) y «Acceso total» (ejecuta): en este Linux no hay aislamiento intermedio, así que «Preguntar» y «Aceptar ediciones» funcionan como «Solo plan». Usa tu clave de la nube o un modelo gratis.'
          : agent === 'agy'
            ? '«Solo plan» y «Preguntar» planifican; «Aceptar ediciones» y «Acceso total» dejan cambiar archivos.'
            : agent === 'opencode'
              ? 'En «Solo plan» usa el agente de planificación; con más acceso puede cambiar archivos y pide permiso en las tarjetas.'
              : agent === 'local'
                ? 'Usa las mismas herramientas y permisos que la Nube (API), pero con un modelo tuyo: nada sale de tus equipos. «Preguntar» pide permiso para cambiar o ejecutar.'
              : agent === 'cloud'
                ? 'Trabaja en la carpeta del proyecto. «Preguntar» pide permiso para cambiar o ejecutar; «Aceptar ediciones», solo para ejecutar. Los archivos que lea se envían al proveedor.'
                : '«Solo plan» rechaza los cambios; «Preguntar» te los pide en las tarjetas; «Aceptar ediciones» y «Acceso total» los aprueban solos.'}
      </T>
      {agent === 'cloud' ? (
        <>
          <T weight="semibold">Proveedor</T>
          <Providers value={options.cloudProvider ?? ''} onPick={(p) => change({ cloudProvider: p, model: undefined })} />
        </>
      ) : null}
      {agent === 'local' ? (
        <>
          <T weight="semibold">Dónde corre</T>
          <Chips values={[{ id: 'phone', label: '📱 Este teléfono' }, { id: 'pc', label: '🖥️ Mi PC' }]} value={options.localWhere ?? 'phone'} onPick={(w) => change({ localWhere: w as 'phone' | 'pc', model: undefined })} />
          <T size={11} tone="muted">
            {options.localWhere === 'pc'
              ? 'Usa el motor de tu computador (Explorar → Mi PC): modelos grandes y herramientas nativas (el motor debe tener soporte de herramientas, llama-server con --jinja). Necesita el túnel abierto.'
              : 'Usa un modelo descargado en el teléfono. Los modelos pequeños sirven para tareas cortas y guiadas; pueden equivocarse al editar o dar vueltas, y con modelos grandes el teléfono se calienta y es lento. Con «Preguntar» revisas cada cambio.'}
          </T>
          {options.localWhere === 'pc' ? <Chip label="Configurar Mi PC" soft onPress={() => router.push('/mi-pc')} /> : null}
        </>
      ) : null}
      {agent === 'local' && options.localWhere === 'pc' ? null : <T weight="semibold">Modelo</T>}
      {agent === 'opencode' ? (
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {openCodeReady ? <Chip label={busy ? 'Encendiendo OpenCode…' : '↻ Actualizar modelos'} soft onPress={loadOpenCode} /> : <Chip label="Instalar OpenCode" onPress={() => router.push('/inicio-sesion')} />}
        </View>
      ) : null}
      {problem ? <T size={12} selectable>{problem}</T> : null}
      {agent === 'cloud' && !options.cloudProvider ? (
        <T size={11} tone="muted">Elige primero un proveedor para ver sus modelos.</T>
      ) : agent === 'local' && options.localWhere === 'pc' ? null : agent === 'local' && !models.length ? (
        <>
          <T size={12} tone="muted">No hay modelos de chat descargados en el teléfono.</T>
          <Chip label="Ir a Modelos" soft onPress={() => router.push('/models')} />
        </>
      ) : (
        // P072 (decisión B): rueda con pocos modelos; con muchos (los 42 de OpenCode), desplegable por grupos como el del chat general.
        <ModelGroupPicker title="" options={models} value={options.model ?? ''} onChange={(m) => change({ model: m || undefined })} />
      )}
      {agent === 'codex' && !models.length ? <T size={11} tone="muted">Codex aún no dio sus modelos (necesita estar instalado y con sesión): se usará el suyo por defecto.</T> : null}
      {agent === 'agy' && !models.length ? <T size={11} tone="muted">Entra en Antigravity y actualiza sus modelos en Perfil → Inicio de sesión.</T> : null}
      {agent === 'claude' ? (
        <>
          <T weight="semibold">Nivel de razonamiento</T>
          <Chips values={[{ id: '', label: 'Predeterminado del modelo' }, ...EFFORTS.map((e) => ({ id: e, label: EFFORT_LABEL[e] }))]} value={options.effort ?? ''} onPick={(e) => change({ effort: (e || undefined) as WorkshopOptions['effort'] })} />
        </>
      ) : null}
      {/* El Agente local es para tareas cortas: ni dispara ni recibe relevos. */}
      {agent !== 'local' ? <ReliefOptions agent={agent} path={path} /> : null}
      <SystemPrompt options={options} change={change} />
    </View>
  );
}
