import { Button, Dialog, Switch } from 'heroui-native';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Linking, Pressable, StatusBar, TextInput, View, useWindowDimensions } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { agyHasToken, cliInstalled, openCodeStatus } from '@pyrohorns/llama/src/terminal';
import { MY_PC } from '@/data/my-pc';
import { MODES, modeById } from '@/data/agents';
import { CLOUD_COMPANIES } from '@/data/cloud-catalog';
import { CLAUDE_CODE_MODELS, CLOUD_MODELS, LOCAL_MODELS, canChat, contextTokens, modelById, type LocalModel } from '@/data/models';
import { cuentaDe, SLOT_LABEL } from '@/lib/cuentas-dobles';
import { refreshAgyModels } from '@/lib/agy-local';
import { formatTokens } from '@/lib/context';
import { describirModelo } from '@/lib/model-purpose';
import { completeProviderOAuth, connectProviderKey, listIntegrations, refreshOpenCodeModels, startProviderOAuth, type Integration, type ProviderOAuth } from '@/lib/opencode-local';
import { isImageModel } from '@/lib/vision';
import { avisoPresupuesto, etiquetaModoPresupuesto, modoPresupuestoAhora, usoRecordado } from '@/lib/opencode-uso';
import { activeModelId, modeModelId, useSettings } from '@/store/settings';
import { CuentaSelector } from './cuenta-selector';
import { useLocalAgents } from '@/store/local-agents';
import { usePalette } from '@/theme/use-palette';
import { Tile3D } from './icons';
import { ModeSkills } from './mode-skills';
import { ModelTile } from './model-tile';
import { Chip } from './premium';
import { Collapsible, SectionLabel } from './list';
import { ModelWheelPicker, type WheelOption } from './model-wheel';
import { WHEEL_MAX } from '@/lib/model-wheel';
import { AutoSelectorConfigModal } from './question-modal';
import { T } from './text';
import { Alert } from '@/components/dialog';
import { locateModel } from '@/lib/native';
import { scanUserModels } from '@/lib/user-models';
import { sortModelsByCapability, SELECTOR_PROVIDERS, type AutoModelCandidate } from '@/lib/auto-model-selector';
import { chatCapabilityScores } from '@/lib/chat-relief';

/** Emoji de cada modo (P91: mismas baldosas 3D que Ajustes). */
export const MODE_EMOJI: Record<string, string> = {
  general: '💬', plan: '🗂️', build: '🧱', code: '💻', debug: '🔍', research: '📚', fun: '🎲', automation: '⚙️', red: '🛡️', blue: '🔐',
};

type Runtime = 'auto' | 'phone' | 'cloud' | 'claude' | 'opencode' | 'agy';

const RUNTIMES: { id: Runtime; label: string; short: string; hint: string; emoji: string }[] = [
  { id: 'auto', label: 'Automático', short: 'Todo', hint: 'Todo lo que tengas', emoji: '🧭' },
  { id: 'claude', label: 'Claude Code · Local', short: 'Claude Code', hint: 'Con tu suscripción (Cuenta 1 o 2)', emoji: '✳️' },
  { id: 'opencode', label: 'OpenCode · Local', short: 'OpenCode', hint: 'Gratis y, con tu llave, tu plan OpenCode Go', emoji: '⬡' },
  { id: 'agy', label: 'Antigravity · Local', short: 'Antigravity', hint: 'Con tu cuenta de Google', emoji: '✦' },
  { id: 'cloud', label: 'Nube', short: 'Nube', hint: 'Con tu clave', emoji: '☁️' },
  { id: 'phone', label: 'Este teléfono', short: 'Teléfono', hint: 'Modelos GGUF y modos', emoji: '📱' },
];

/** Una opción dentro de un desplegable: baldosa, nombre y detalle; la elegida, con fondo de fuego suave. */
function OptionRow({ on, label, description, hint, onPress, tile, favorite }: { on: boolean; label: string; description?: string; hint?: string; onPress: () => void; tile: ReactNode; favorite?: { on: boolean; toggle: () => void } }) {
  const pal = usePalette();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 14, backgroundColor: on ? 'rgba(255,106,26,0.18)' : 'transparent' }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="radio"
        accessibilityState={{ checked: on }}
        style={({ pressed }) => ({
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingHorizontal: 10,
          paddingVertical: 8,
          borderRadius: 14,
          backgroundColor: !on && pressed ? pal.surface2 : 'transparent',
        })}
      >
        {tile}
        <View style={{ flex: 1, gap: 1 }}>
          <T size={14} weight={on ? 'semibold' : 'medium'} numberOfLines={1}>
            {label}
          </T>
          {description ? <T size={11} tone="muted" numberOfLines={2}>{description}</T> : null}
          {hint ? (
            <T size={description ? 9 : 11} tone="muted" numberOfLines={1}>
              {hint}
            </T>
          ) : null}
        </View>
        {on ? <T size={15}>✓</T> : null}
      </Pressable>
      {favorite ? (
        <Pressable onPress={favorite.toggle} accessibilityRole="button" accessibilityLabel={favorite.on ? `Quitar ${label} de favoritos` : `Poner ${label} en favoritos`} hitSlop={8} style={{ paddingHorizontal: 10, paddingVertical: 10 }}>
          <T size={15} style={{ opacity: favorite.on ? 1 : 0.35 }}>⭐</T>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Una empresa de la nube con sus modelos, plegada hasta que se toca. */
function CloudGroup({
  name,
  note,
  models,
  active,
  onPick,
  open,
  onToggle,
  favoriteOf,
}: {
  name: string;
  note: string;
  models: LocalModel[];
  active: string | null;
  onPick: (id: string | null) => void;
  open: boolean;
  onToggle: () => void;
  favoriteOf: (id: string) => { on: boolean; toggle: () => void };
}) {
  const chosen = models.find((m) => m.id === active);
  return (
    <Collapsible
      title={name}
      detail={chosen ? `Elegido: ${chosen.name}` : `${models.length} ${models.length === 1 ? 'modelo' : 'modelos'}`}
      open={open}
      onToggle={onToggle}
    >
      <T size={11} tone="muted">
        {note}
      </T>
      {models.map((m) => (
        <OptionRow key={m.id} tile={<ModelTile id={m.id} size={30} />} label={m.name} description={describirModelo(m, 'cloud')} hint={m.cloud?.apiModel} on={active === m.id} onPress={() => onPick(active === m.id ? null : m.id)} favorite={favoriteOf(m.id)} />
      ))}
    </Collapsible>
  );
}

/** Conectar una cuenta o clave dentro de OpenCode: lo que ofrece su servidor, con clave o con OAuth. */
function ProviderConnect() {
  const pal = usePalette();
  const [list, setList] = useState<Integration[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [keyFor, setKeyFor] = useState<Integration | null>(null);
  const [secret, setSecret] = useState('');
  const [oauth, setOauth] = useState<(ProviderOAuth & { provider: string; code: string }) | null>(null);

  const load = () => {
    setBusy(true);
    setProblem(null);
    void listIntegrations()
      .then(setList)
      .catch((e: unknown) => setProblem(e instanceof Error ? e.message : 'No se pudo leer la lista.'))
      .finally(() => setBusy(false));
  };
  // Se pide al abrirse esta sección.
  useEffect(load, []);

  const fail = (e: unknown, fallback: string) => setProblem(e instanceof Error ? e.message : fallback);
  const saveKey = () => {
    if (!keyFor || !secret.trim()) return;
    setBusy(true);
    setProblem(null);
    void connectProviderKey(keyFor.id, secret)
      .then(() => {
        setKeyFor(null);
        setSecret('');
        load();
      })
      .catch((e: unknown) => fail(e, 'No se pudo guardar la clave.'))
      .finally(() => setBusy(false));
  };
  const beginOAuth = (provider: Integration, methodId?: string) => {
    setBusy(true);
    setProblem(null);
    void startProviderOAuth(provider.id, methodId)
      .then((attempt) => {
        setOauth({ ...attempt, provider: provider.id, code: '' });
        void Linking.openURL(attempt.url);
      })
      .catch((e: unknown) => fail(e, 'No se pudo empezar el inicio de sesión.'))
      .finally(() => setBusy(false));
  };
  const finishOAuth = () => {
    if (!oauth) return;
    setBusy(true);
    setProblem(null);
    void completeProviderOAuth(oauth.provider, oauth.attemptId, oauth.code)
      .then(() => {
        setOauth(null);
        load();
      })
      .catch((e: unknown) => fail(e, 'No se pudo terminar el inicio de sesión.'))
      .finally(() => setBusy(false));
  };
  const field = { borderWidth: 1, borderColor: pal.line, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, color: pal.text, fontSize: 12 } as const;

  return (
    <View style={{ gap: 8 }}>
      {busy && !list ? <T size={11} tone="muted">Mirando las cuentas de OpenCode…</T> : null}
      {problem ? <T size={11} style={{ color: pal.ink }}>{problem}</T> : null}
      {list?.length === 0 ? <T size={11} tone="muted">OpenCode no ofreció ninguna cuenta que conectar.</T> : null}
      {(list ?? []).map((p) => (
        <View key={p.id} style={{ gap: 6, borderRadius: 12, borderWidth: 1, borderColor: pal.line, padding: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <T size={12} weight="semibold" style={{ flex: 1 }}>{p.name}</T>
            {p.connected ? <T size={11} tone="muted">✓ Conectado</T> : null}
          </View>
          {keyFor?.id === p.id ? (
            <View style={{ gap: 6 }}>
              <TextInput value={secret} onChangeText={setSecret} placeholder="Clave de API" placeholderTextColor={pal.muted} secureTextEntry autoCapitalize="none" autoCorrect={false} accessibilityLabel={`Clave de ${p.name}`} style={field} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Chip label="Guardar" onPress={saveKey} />
                <Chip label="Cancelar" soft onPress={() => { setKeyFor(null); setSecret(''); }} />
              </View>
            </View>
          ) : oauth?.provider === p.id ? (
            <View style={{ gap: 6 }}>
              <T size={11} tone="muted">{oauth.instructions || 'Abre la página, entra, y pega aquí el código si te lo da.'}</T>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                <Chip label="Abrir la página" onPress={() => void Linking.openURL(oauth.url)} />
              </View>
              <TextInput value={oauth.code} onChangeText={(v) => setOauth((o) => o && { ...o, code: v })} placeholder="Código (si te lo pide)" placeholderTextColor={pal.muted} autoCapitalize="none" autoCorrect={false} accessibilityLabel="Código de la página" style={field} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Chip label={busy ? 'Terminando…' : 'Terminar'} onPress={finishOAuth} />
                <Chip label="Cancelar" soft onPress={() => setOauth(null)} />
              </View>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {p.methods.filter((m) => m.type === 'key').map((m) => (
                <Chip key={`k-${m.id ?? ''}`} label={m.label ?? 'Conectar con clave'} soft onPress={() => { setKeyFor(p); setSecret(''); }} />
              ))}
              {p.methods.filter((m) => m.type === 'oauth').map((m) => (
                <Chip key={`o-${m.id ?? ''}`} label={m.label ?? 'Entrar con la cuenta'} onPress={() => beginOAuth(p, m.id)} />
              ))}
            </View>
          )}
        </View>
      ))}
      <View style={{ flexDirection: 'row' }}>
        <Chip label={busy ? 'Mirando…' : '↻ Volver a mirar'} soft onPress={load} />
      </View>
    </View>
  );
}

/**
 * Selector de modelo y entorno de ejecución (estilo and-code): buscador, entorno, favoritos, recientes y todos los
 * modelos (GGUF, nube, OpenCode y Antigravity), con los ajustes del chat al final.
 */
export function AgentPicker({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const s = useSettings();
  const pal = usePalette();
  const insets = useSafeAreaInsets();
  const current = modelById(activeModelId(s));
  const auto = modelById(modeModelId(s));
  // Lo que ahorra la memoria ligera con este modelo (0: no cambia).
  const saved = current.cloud || current.localAgent ? 0 : Math.round(((current.defaultCtx - contextTokens(current, false, true)) * current.kvKBPerToken) / 1024);
  const openCode = useLocalAgents((x) => x.openCode);
  const agy = useLocalAgents((x) => x.agy);
  const favorites = useLocalAgents((x) => x.favorites);
  const recents = useLocalAgents((x) => x.recents);
  const toggleFavorite = useLocalAgents((x) => x.toggleFavorite);
  const touch = useLocalAgents((x) => x.touch);
  const [query, setQuery] = useState('');
  const [configOpen, setConfigOpen] = useState(false);
  const [runtime, setRuntime] = useState<Runtime>('auto');
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  // Todo plegado, salvo donde está el modelo de la nube que ya tengas elegido.
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'es');
  const companies = [MY_PC, ...CLOUD_COMPANIES].map((c) => ({ c, models: CLOUD_MODELS.filter((m) => m.cloud?.provider === c.id) })).filter((g) => g.models.length > 0);
  const withoutKey = companies.filter((g) => g.c.keyless).sort((a, b) => byName(a.c, b.c));
  const withKey = companies.filter((g) => !g.c.keyless).sort((a, b) => byName(a.c, b.c));
  const [expanded, setExpanded] = useState<string[]>(() => {
    const g = companies.find((x) => x.models.some((m) => m.id === s.modelOverride));
    // P069: el plan de pago de OpenCode (Go) empieza abierto.
    return g ? [g.c.keyless ? 'sin-clave' : 'con-clave', g.c.id, 'oc-opencode-go'] : ['oc-opencode-go'];
  });
  // P91: Modo, Profundo, modelo e imágenes también se pliegan (para ahorrar espacio); Modo empieza abierto.
  const [openMain, setOpenMain] = useState<string[]>(['modo']);
  const flip = (key: string) => setOpenMain((keys) => (keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key]));
  const toggle = (key: string) => setExpanded((keys) => (keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key]));
  const [, setScanned] = useState(0);
  useEffect(() => {
    if (!open) return;
    scanUserModels();
    setScanned((n) => n + 1);
    setQuery('');
  }, [open]);
  // Al abrir, si hay sesión de Google y no hay modelos, se piden una vez (sin bloquear la pantalla).
  useEffect(() => {
    if (!open || agy.length || !agyHasToken() || busy) return;
    setBusy('agy');
    void refreshAgyModels()
      .catch(() => {})
      .finally(() => setBusy(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const vision = LOCAL_MODELS.find((m) => m.id === s.visionModelId);
  // Spec 002 (B): Claude Code con tu suscripción, si está instalado en Debian; la cuenta (1 o 2) se escoge con él.
  const claudeReady = cliInstalled('claude') === true;
  const claudeSlot = cuentaDe(s.cuentaAgente, 'claude');
  const { height } = useWindowDimensions();
  const show = (r: Runtime) => runtime === 'auto' || runtime === r;
  const q = query.trim().toLowerCase();
  const matches = (...texts: (string | undefined)[]) => !q || texts.some((t) => (t ?? '').toLowerCase().includes(q));
  const favoriteOf = (id: string) => ({ on: favorites.includes(id), toggle: () => toggleFavorite(id) });
  const pick = (id: string) => {
    s.setModelOverride(id);
    touch(id);
  };
  const pickMode = (id: (typeof MODES)[number]['id']) => {
    if (id === 'red' && !s.redAccepted) {
      // S13: la primera vez que se abre Red Cyber se acepta el uso responsable.
      Alert.alert('Red Cyber: uso responsable', 'Es para pruebas autorizadas: sistemas propios, con permiso del dueño o retos CTF. Úsalo solo así.', [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Acepto', onPress: () => { s.acceptRed(); s.setMode(id); } },
      ]);
      return;
    }
    s.setMode(id);
  };

  // Solo los que están de verdad en el teléfono (el catálogo trae modelos de referencia que quizá nunca bajaste); el elegido se queda aunque falte, para poder cambiarlo.
  const phone = LOCAL_MODELS.filter((m) => canChat(m) && !isImageModel(m) && (m.id === s.modelOverride || locateModel(m.file) !== null));
  const cloudAll = CLOUD_MODELS;
  const openCodeGroups = useMemo(() => {
    const map = new Map<string, { name: string; models: typeof openCode }>();
    for (const m of openCode) {
      const key = m.providerId ?? m.providerName ?? 'opencode';
      const group = map.get(key) ?? { name: m.providerName ?? key, models: [] };
      group.models.push(m);
      map.set(key, group);
    }
    // P069: primero tu plan de pago (OpenCode Go), luego lo demás.
    return [...map.entries()].sort(([a], [b]) => Number(b === 'opencode-go') - Number(a === 'opencode-go'));
  }, [openCode]);
  const openCodePago = openCode.filter((m) => m.providerId === 'opencode-go').length;
  const allModels = useMemo(
    () => [
      ...phone.map((m) => ({ kind: 'model' as const, id: m.id, name: m.name, hint: m.role, description: describirModelo(m, 'phone'), thinking: m.thinking })),
      ...cloudAll.map((m) => ({ kind: 'model' as const, id: m.id, name: m.name, hint: m.cloud?.apiModel, description: describirModelo(m, 'cloud'), thinking: false })),
      ...CLAUDE_CODE_MODELS.map((m) => ({ kind: 'model' as const, id: m.id, name: m.name, hint: m.localAgent?.model || m.id, description: describirModelo(m, 'claude-code'), thinking: true })),
      ...openCode.map((m) => ({ kind: 'model' as const, id: m.id, name: m.name, hint: m.technical, description: describirModelo(m, 'opencode'), thinking: m.thinking })),
      ...agy.map((m) => ({ kind: 'model' as const, id: m.id, name: m.name, hint: m.technical, description: describirModelo(m, 'antigravity'), thinking: m.thinking })),
    ],
    [phone, cloudAll, openCode, agy],
  );
  const resolve = (ids: string[]) => ids.map((id) => allModels.find((m) => m.id === id)).filter((m): m is (typeof allModels)[number] => !!m);
  const favoriteModels = resolve(favorites);
  const recentModels = resolve(recents);

  /* R6, R7 y R9: la lista de modelos se muestra como rueda compacta, ordenada por capacidad cuando el selector es automático. */
  const wheelOptions = useMemo<WheelOption[]>(() => {
    const off = new Set(SELECTOR_PROVIDERS.map((p) => p.id).filter((id) => !s.autoSelector.providers.includes(id)));
    const candidates: AutoModelCandidate[] = [
      ...phone.map((m) => ({ id: m.id, label: m.name, provider: 'phone', available: true, scores: chatCapabilityScores(m) })),
      ...cloudAll.map((m) => ({ id: m.id, label: m.name, provider: m.cloud?.provider ?? 'cloud', available: true, scores: chatCapabilityScores(m) })),
      ...(claudeReady ? CLAUDE_CODE_MODELS.map((m) => ({ id: m.id, label: m.name, provider: 'claude-code', available: true, scores: chatCapabilityScores(m) })) : []),
      ...openCode.map((m) => ({ id: m.id, label: m.name, provider: m.providerId ?? 'opencode', available: true, scores: chatCapabilityScores(m) })),
      ...agy.map((m) => ({ id: m.id, label: m.name, provider: 'agy', available: true, scores: chatCapabilityScores(m) })),
    ];
    const kept = candidates.filter((c) => c.id === s.modelOverride || !off.has(c.provider));
    const ordered = s.autoSelector.mode === 'manual' ? kept : sortModelsByCapability(kept);
    return ordered.map((c) => {
      const model = allModels.find((m) => m.id === c.id);
      return { id: c.id, label: c.label, hint: model?.hint, description: model?.description };
    });
  }, [phone, cloudAll, openCode, agy, allModels, s.autoSelector, s.modelOverride, claudeReady]);
  const modelRow = (m: { id: string; name: string; description?: string; hint?: string; thinking?: boolean }) => (
    <OptionRow key={m.id} tile={<ModelTile id={m.id} size={30} />} label={m.name} description={m.description} hint={`${m.hint ?? ''}${m.thinking ? ' · 🧠 razona' : ''}`.trim()} on={s.modelOverride === m.id} onPress={() => pick(m.id)} favorite={favoriteOf(m.id)} />
  );
  const results = q
    ? [
        ...MODES.filter((m) => matches(m.label, m.hint)).map((m) => ({ kind: 'mode' as const, id: m.id, name: m.label, hint: `Modo · ${m.hint}` })),
        ...allModels.filter((m) => matches(m.name, m.description, m.hint, m.id)),
      ]
    : [];

  const refreshOpenCode = () => {
    if (busy) return;
    if (!cliInstalled('opencode')) {
      setNote('OpenCode no está instalado. Instálalo en Perfil → Inicio de sesión.');
      return;
    }
    setBusy('opencode');
    setNote('Encendiendo OpenCode y buscando sus modelos…');
    void refreshOpenCodeModels()
      .then((list) => setNote(list.length ? `${list.length} modelos de OpenCode.` : 'OpenCode no ofreció ningún modelo.'))
      .catch((e: unknown) => setNote(e instanceof Error ? e.message : 'No se pudo encender OpenCode.'))
      .finally(() => setBusy(null));
  };
  const refreshAgy = () => {
    if (busy) return;
    setBusy('agy');
    setNote('Preguntando a Antigravity sus modelos…');
    void refreshAgyModels()
      .then((list) => setNote(list.length ? `${list.length} modelos de Antigravity.` : 'Antigravity no ofreció ningún modelo. ¿Entraste con tu cuenta?'))
      .catch(() => setNote('No se pudo preguntar a Antigravity.'))
      .finally(() => setBusy(null));
  };

  return (
    <>
    <Dialog isOpen={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay />
        {/* P116: dentro del Modal los márgenes seguros pueden llegar en 0 (Huawei/Android 13+): se toma el mayor entre ellos, la barra de estado y un mínimo, para que ni el título ni «Listo» queden bajo las barras del sistema. */}
        <Dialog.Content style={{ paddingTop: Math.max(insets.top, StatusBar.currentHeight ?? 0, 28) + 12, paddingBottom: Math.max(insets.bottom, 40) + 12 }}>
          <Dialog.Close accessibilityLabel="Cerrar" style={{ marginTop: 4 }} />
          <Dialog.Title>Seleccionar modelo y entorno de ejecución</Dialog.Title>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Buscar modelos"
            placeholderTextColor={pal.muted}
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="Buscar modelos"
            style={{ borderRadius: 14, borderWidth: 1, borderColor: pal.line, color: pal.text, paddingHorizontal: 12, paddingVertical: 8, marginTop: 8 }}
          />
          {/* P069: las dos acciones como fichas (en el pie no cabían y se partían: «Sel ector», «Conec tar un»). */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
            <Chip label="⚙️ Selector automático" soft onPress={() => setConfigOpen(true)} />
            <Chip label="⚖️ Reparto de modelos" soft onPress={() => { onOpenChange(false); router.push('/reparto-modelos'); }} />
            <Chip label="＋ Conectar proveedor" soft onPress={() => { onOpenChange(false); router.push('/cloud'); }} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8, padding: 10, borderRadius: 14, backgroundColor: pal.surface2 }}>
            <ModelTile id={current.id} size={30} />
            <View style={{ flex: 1 }}>
              <T size={11} tone="muted">Elegido ahora</T>
              <T size={14} weight="semibold" numberOfLines={1}>{s.modelOverride ? current.name : `Automático · ${auto.name}`}</T>
            </View>
          </View>
          <ScrollView
            style={{ maxHeight: Math.max(260, height * 0.58) }}
            contentContainerStyle={{ gap: 8, paddingTop: 8, paddingBottom: 8 }}
            nestedScrollEnabled
            showsVerticalScrollIndicator
            keyboardShouldPersistTaps="handled"
          >
            {q ? (
              <>
                <SectionLabel>Resultados</SectionLabel>
                {results.length === 0 ? <T size={12} tone="muted">Nada con «{query.trim()}».</T> : null}
                {results.map((r) =>
                  r.kind === 'mode' ? (
                    <OptionRow key={`mode-${r.id}`} tile={<Tile3D emoji={MODE_EMOJI[r.id] ?? '💬'} size={30} />} label={r.name} hint={r.hint} on={s.mode === r.id && !s.modelOverride} onPress={() => pickMode(r.id)} />
                  ) : (
                    modelRow(r)
                  ),
                )}
              </>
            ) : (
              <>
                {/* P069: el entorno es un filtro en fichas (antes, una lista desplegable más entre las demás). */}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {RUNTIMES.map((r) => (
                    <Chip key={r.id} label={`${r.emoji} ${r.short}`} soft={runtime !== r.id} onPress={() => setRuntime(r.id)} />
                  ))}
                </View>

                {favoriteModels.length ? (
                  <>
                    <SectionLabel>Favoritos</SectionLabel>
                    {favoriteModels.map(modelRow)}
                  </>
                ) : null}
                {recentModels.length ? (
                  <>
                    <SectionLabel>Recientes</SectionLabel>
                    {recentModels.map(modelRow)}
                  </>
                ) : null}

                {show('claude') ? (
                  <Collapsible
                    tile={<Tile3D emoji="✳️" size={40} />}
                    title="Claude Code · Local"
                    detail={claudeReady ? `Con tu suscripción · ${SLOT_LABEL[claudeSlot]}` : 'Falta instalarlo (Perfil → Inicio de sesión)'}
                    open={openMain.includes('claude')}
                    onToggle={() => flip('claude')}
                  >
                    <T size={11} tone="muted" style={{ paddingHorizontal: 6 }}>
                      {claudeReady
                        ? 'Claude Code dentro de tu teléfono, con tu cuenta de Claude (no con una clave de API). En el chat solo responde: sin herramientas, no lee ni cambia archivos.'
                        : 'Falta Claude Code: se instala al iniciar sesión en Perfil → Inicio de sesión.'}
                    </T>
                    <View style={{ paddingHorizontal: 6 }}>
                      <CuentaSelector service="claude" onLeave={() => onOpenChange(false)} />
                    </View>
                    {claudeReady ? CLAUDE_CODE_MODELS.map((m) => modelRow({ id: m.id, name: m.name, hint: m.localAgent?.model || m.id, description: describirModelo(m, 'claude-code'), thinking: true })) : null}
                  </Collapsible>
                ) : null}

                {show('opencode') ? (
                  <Collapsible
                    tile={<Tile3D emoji="⬡" size={40} />}
                    title="OpenCode · Local"
                    detail={openCode.length ? (openCodePago ? `${openCodePago} de tu plan OpenCode Go · ${openCode.length - openCodePago} gratis` : `${openCode.length} modelos gratis · sin tu llave de pago`) : 'Aún sin modelos: enciéndelo para verlos'}
                    open={openMain.includes('opencode')}
                    onToggle={() => flip('opencode')}
                  >
                    {/* P100: el presupuesto de OpenCode Go también se ve aquí, donde se elige el modelo (solo si ya aprieta). */}
                    {modoPresupuestoAhora() !== 'normal' && avisoPresupuesto(usoRecordado()?.uso ?? null) ? (
                      <View style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 12, padding: 8, gap: 2, marginHorizontal: 6 }}>
                        <T size={12} weight="semibold">{`Presupuesto Go: ${etiquetaModoPresupuesto[modoPresupuestoAhora()]}`}</T>
                        <T size={11} tone="muted">{avisoPresupuesto(usoRecordado()?.uso ?? null)}</T>
                      </View>
                    ) : null}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6 }}>
                      <T size={11} tone="muted" style={{ flex: 1 }}>
                        {cliInstalled('opencode') ? (openCodeStatus().running ? 'Servidor encendido en el teléfono.' : 'Servidor apagado: se enciende al enviar o al buscar modelos.') : 'Falta OpenCode: se instala en Perfil → Inicio de sesión.'}
                      </T>
                      <Pressable hitSlop={8} onPress={refreshOpenCode} accessibilityRole="button" accessibilityLabel="Actualizar los modelos de OpenCode" style={{ padding: 8, opacity: busy ? 0.5 : 1 }}>
                        <T size={12} weight="semibold">{busy === 'opencode' ? 'Buscando…' : '↻ Actualizar'}</T>
                      </Pressable>
                    </View>
                    {openCodeGroups.map(([key, group]) => (
                      <Collapsible key={key} title={key === 'opencode-go' ? `⭐ ${group.name} · tu plan` : group.name} detail={`${group.models.length} modelos${key === 'opencode-go' ? ' de pago' : ''}`} open={expanded.includes(`oc-${key}`)} onToggle={() => toggle(`oc-${key}`)}>
                        {group.models.map((m) => modelRow({ id: m.id, name: m.name, hint: m.technical, description: describirModelo(m, 'opencode'), thinking: m.thinking }))}
                      </Collapsible>
                    ))}
                    <View style={{ paddingHorizontal: 6 }}>
                      <CuentaSelector service="opencode" onLeave={() => onOpenChange(false)} />
                    </View>
                    <Collapsible title="Conectar un proveedor" detail="Cuentas y claves dentro de OpenCode" open={openMain.includes('oc-connect')} onToggle={() => flip('oc-connect')}>
                      <ProviderConnect />
                    </Collapsible>
                  </Collapsible>
                ) : null}

                {show('agy') ? (
                  <Collapsible
                    tile={<Tile3D emoji="✦" size={40} />}
                    title="Antigravity · Local"
                    detail={agy.length ? `${agy.length} modelos de tu cuenta` : agyHasToken() ? 'Aún sin modelos: actualízalos' : 'Entra con tu cuenta de Google'}
                    open={openMain.includes('agy')}
                    onToggle={() => flip('agy')}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6 }}>
                      <T size={11} tone="muted" style={{ flex: 1 }}>
                        {cliInstalled('agy') ? (agyHasToken() ? 'Con sesión de Google.' : 'Sin sesión: entra en Perfil → Inicio de sesión.') : 'Falta Antigravity: se instala en Perfil → Inicio de sesión.'}
                      </T>
                      {agyHasToken() ? (
                        <Pressable hitSlop={8} onPress={refreshAgy} accessibilityRole="button" accessibilityLabel="Actualizar los modelos de Antigravity" style={{ padding: 8, opacity: busy ? 0.5 : 1 }}>
                          <T size={12} weight="semibold">{busy === 'agy' ? 'Buscando…' : '↻ Actualizar'}</T>
                        </Pressable>
                      ) : (
                        <Pressable hitSlop={8} onPress={() => (onOpenChange(false), router.push('/inicio-sesion'))} accessibilityRole="button" accessibilityLabel="Abrir Inicio de sesión" style={{ padding: 8 }}>
                          <T size={12} weight="semibold">Entrar →</T>
                        </Pressable>
                      )}
                    </View>
                    <View style={{ paddingHorizontal: 6 }}>
                      <CuentaSelector service="antigravity" onLeave={() => onOpenChange(false)} />
                    </View>
                    {agy.map((m) => modelRow({ id: m.id, name: m.name, hint: m.technical, description: describirModelo(m, 'antigravity'), thinking: m.thinking }))}
                  </Collapsible>
                ) : null}

                {show('cloud') ? (
                  <>
                    <SectionLabel>Nube</SectionLabel>
                    {[
                      { key: 'sin-clave', title: 'Nube · sin clave', hint: '', groups: withoutKey },
                      { key: 'con-clave', title: 'Nube · con clave', hint: ' · la clave se pone en Perfil → Agente en la nube', groups: withKey },
                    ].map((section) => {
                      const chosen = section.groups.flatMap((g) => g.models).find((m) => m.id === s.modelOverride);
                      return (
                        <Collapsible
                          key={section.key}
                          tile={<Tile3D emoji={section.key === 'sin-clave' ? '☁️' : '🔑'} size={40} />}
                          title={section.title}
                          detail={chosen ? `Elegido: ${chosen.name}` : `${section.groups.length} ${section.groups.length === 1 ? 'empresa' : 'empresas'}${section.hint}`}
                          open={expanded.includes(section.key)}
                          onToggle={() => toggle(section.key)}
                        >
                          {section.groups.map((g) => (
                            <View key={g.c.id} style={{ gap: 6 }}>
                              <CloudGroup name={g.c.name} note={g.c.free} models={g.models} active={s.modelOverride} onPick={(id) => (id ? pick(id) : s.setModelOverride(null))} open={expanded.includes(g.c.id)} onToggle={() => toggle(g.c.id)} favoriteOf={favoriteOf} />
                              {g.c.id === 'openrouter' && expanded.includes(g.c.id) ? <View style={{ paddingHorizontal: 6 }}><CuentaSelector service="openrouter" onLeave={() => onOpenChange(false)} /></View> : null}
                            </View>
                          ))}
                        </Collapsible>
                      );
                    })}
                  </>
                ) : null}

                {show('phone') ? (
                  <>
                    <Collapsible
                      tile={<Tile3D emoji={MODE_EMOJI[s.mode] ?? '💬'} size={40} />}
                      title="Modo"
                      detail={`${modeById(s.mode).label} · usa ${auto.name}`}
                      open={openMain.includes('modo')}
                      onToggle={() => flip('modo')}
                    >
                      {MODES.map((m) => (
                        <View key={m.id}>
                          <OptionRow tile={<Tile3D emoji={MODE_EMOJI[m.id] ?? '💬'} size={30} />} label={m.label} hint={m.hint} on={s.mode === m.id && !s.modelOverride} onPress={() => pickMode(m.id)} />
                          {s.mode === m.id ? <ModeSkills mode={m.id} /> : null}
                        </View>
                      ))}
                    </Collapsible>

                    <Collapsible
                      tile={<Tile3D emoji="📱" size={40} />}
                      title="Teléfono"
                      detail={`${phone.length} modelos GGUF · el del modo: ${auto.name}`}
                      open={openMain.includes('telefono')}
                      onToggle={() => flip('telefono')}
                    >
                      <OptionRow tile={<Tile3D emoji="✨" size={30} />} label="Automático" hint={`El del modo: ${auto.name}`} on={s.modelOverride === null} onPress={() => s.setModelOverride(null)} />
                      {phone.map(modelRow)}
                    </Collapsible>
                  </>
                ) : null}

                {/* P072 (decisión B): la rueda solo con pocos modelos; con muchos, los grupos de arriba ya los muestran. */}
                {wheelOptions.length && wheelOptions.length <= WHEEL_MAX ? (
                  <Collapsible
                    tile={<Tile3D emoji="🎡" size={40} />}
                    title="Rueda de todos los modelos"
                    detail={`${wheelOptions.length} modelos${s.autoSelector.mode === 'manual' ? '' : ', del más capaz al menos'}`}
                    open={openMain.includes('rueda')}
                    onToggle={() => flip('rueda')}
                  >
                    <ModelWheelPicker title="Modelos · rueda" options={wheelOptions} value={s.modelOverride} onChange={pick} visibleItems={3} searchable={false} />
                  </Collapsible>
                ) : null}

                {note ? <T size={11} tone="muted" style={{ paddingHorizontal: 6 }}>{note}</T> : null}

                <SectionLabel>Ajustes del chat</SectionLabel>

                <Collapsible
                  tile={<Tile3D emoji={s.shortContext ? '🪶' : '🐘'} size={40} />}
                  title="Memoria de la conversación"
                  detail={s.shortContext ? 'Ligera · 4.096' : 'Amplia · la del modelo (hasta 8.192)'}
                  open={openMain.includes('memoria')}
                  onToggle={() => flip('memoria')}
                >
                  <OptionRow tile={<Tile3D emoji="🪶" size={30} />} label="Ligera · 4.096" hint={saved ? `Usa unos ${saved} MB menos de RAM con ${current.name}` : 'Gasta menos RAM'} on={s.shortContext} onPress={() => s.setShortContext(true)} />
                  <OptionRow tile={<Tile3D emoji="🐘" size={30} />} label="Amplia · hasta 8.192" hint="Recuerda más de la conversación y admite habilidades largas" on={!s.shortContext} onPress={() => s.setShortContext(false)} />
                  <T size={11} tone="muted" style={{ paddingHorizontal: 10 }}>
                    {saved ? 'Al cambiar, el modelo se vuelve a cargar.' : `Con ${current.name} no cambia nada: su memoria ya es corta o va en otro entorno.`}
                  </T>
                </Collapsible>

                <Collapsible
                  tile={<Tile3D emoji="✨" size={40} on={s.deep} />}
                  title="Profundo"
                  detail={`Razonamiento y más contexto · ${s.deep ? 'encendido' : 'apagado'}`}
                  open={openMain.includes('profundo')}
                  onToggle={() => flip('profundo')}
                >
                  <Pressable
                    onPress={s.toggleDeep}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 4 }}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: s.deep }}
                  >
                    <T size={12} tone="muted" style={{ flex: 1 }}>
                      {current.thinking
                        ? `${current.name} razona antes de responder · contexto ${formatTokens(contextTokens(current, true, s.shortContext))}`
                        : `${current.name} no razona; solo amplía el contexto a ${formatTokens(contextTokens(current, true, s.shortContext))}`}
                    </T>
                    <Switch isSelected={s.deep} onSelectedChange={s.setDeep} />
                  </Pressable>
                </Collapsible>

                <Collapsible
                  tile={<Tile3D emoji="🖼️" size={40} />}
                  title="Para imágenes"
                  detail={vision ? vision.name : 'Automático · miran las fotos que adjuntas'}
                  open={openMain.includes('imagenes')}
                  onToggle={() => flip('imagenes')}
                >
                  <OptionRow tile={<Tile3D emoji="✨" size={30} />} label="Automático" hint="El primero que esté listo" on={s.visionModelId === null} onPress={() => s.setVisionModelId(null)} />
                  {LOCAL_MODELS.filter((m) => isImageModel(m) && m.mmproj).map((m) => (
                    <OptionRow key={m.id} tile={<ModelTile id={m.id} size={30} />} label={m.name} on={s.visionModelId === m.id} onPress={() => s.setVisionModelId(m.id)} />
                  ))}
                </Collapsible>
              </>
            )}
          </ScrollView>
          <Button style={{ marginTop: 12 }} onPress={() => onOpenChange(false)}>
            <Button.Label>Listo</Button.Label>
          </Button>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog>
    <AutoSelectorConfigModal
      open={configOpen}
      initialMode={s.autoSelector.mode}
      initialProviders={s.autoSelector.providers}
      onSave={(mode, providers) => { s.setAutoSelector({ mode, providers }); setConfigOpen(false); }}
      onClose={() => setConfigOpen(false)}
    />
    </>
  );
}
