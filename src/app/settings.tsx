import { installVoiceAccessFlow, voiceAccessStatus, voiceAccessText } from '@/lib/voice-access';
import { a11yEnabled, ignoringBatteryOptimizations, isAssistant, openAccessibilitySettings, openBackgroundSettings, requestIgnoreBatteryOptimizations } from '@pyrohorns/llama';
import { router, useLocalSearchParams } from 'expo-router';
import { ModelTile } from '@/components/model-tile';
import { Button, Dialog, Input, Switch, useToast } from 'heroui-native';
import { useEffect, useState } from 'react';
import { AppState, Pressable, ScrollView, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Collapsible, Group, Item, PlasmaTag, SectionLabel } from '@/components/list';
import { Glass } from '@/components/glass';
import { Mascot } from '@/components/mascot';
import { Tile3D } from '@/components/icons';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { DesktopSettings } from '@/components/desktop-settings';
import { DictationSettings } from '@/components/dictation-settings';
import { desktop } from '@/lib/desktop';
import { VoiceSettings } from '@/components/voice-settings';
import { APP_BUILD } from '@/lib/app-build';
import { errorSummary } from '@/lib/log';
import { chosenAppVoice, spanishVoiceAvailable, speakText } from '@/lib/voice/speak';
import { VOICE_MODEL, installVoiceModel, voiceModelInstalled } from '@/lib/voice/model';
import { useBoot } from '@/store/boot';
import { useChat } from '@/store/chat';
import { useSettings } from '@/store/settings';
import { THEMES } from '@/theme/tokens';
import { Chips } from '@/components/chips';
import { AUTO_CLOSE_OPTIONS, autoCloseText, normalizeAutoClose } from '@/lib/inactividad';
import { useTheme } from '@/theme/use-palette';
import { LinearGradient } from 'expo-linear-gradient';
import { usePalette } from '@/theme/use-palette';
import { openAssistantSettings } from '@pyrohorns/llama';

/** Tamaño de letra (interfaz y código, por separado): chips en vez de deslizador, igual que velocidad/tono de voz. */
const FONT_SIZES: { id: 'chica' | 'normal' | 'grande' | 'enorme'; label: string }[] = [
  { id: 'chica', label: 'Pequeña' },
  { id: 'normal', label: 'Normal' },
  { id: 'grande', label: 'Grande' },
  { id: 'enorme', label: 'Muy grande' },
];
const FONT_SIZE_VALUE: Record<(typeof FONT_SIZES)[number]['id'], number> = { chica: 0.88, normal: 1, grande: 1.15, enorme: 1.3 };
const fontSizeId = (scale: number): (typeof FONT_SIZES)[number]['id'] =>
  (Object.keys(FONT_SIZE_VALUE) as (keyof typeof FONT_SIZE_VALUE)[]).reduce((best, id) => (Math.abs(FONT_SIZE_VALUE[id] - scale) < Math.abs(FONT_SIZE_VALUE[best] - scale) ? id : best), 'normal' as const);

const ARCHIVE_DAYS = [7, 14, 30, 90];
const ARCHIVE_LIMITS = [20, 50, 100, 200];

/**
 * Reemplazo de Celia: ¿PyroHorns es el asistente digital? ¿El ahorro de batería puede cerrarlo? Se vuelve a mirar al volver de los ajustes.
 * Cuando es el asistente, el sistema mantiene enlazado su servicio; aun así, en Huawei se pide quitar la optimización de batería.
 */
function AssistantControl() {
  const read = () => ({ role: isAssistant(), battery: ignoringBatteryOptimizations(), voice: voiceAccessStatus() });
  const [state, setState] = useState(read);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (a) => a === 'active' && setState(read()));
    return () => sub.remove();
  }, []);
  return (
    <>
      <Item
        icon="spark"
        title="Asistente del teléfono"
        subtitle={
          state.role
            ? 'Es tu asistente digital: el gesto de asistente abre PyroHorns. Si Celia sigue saliendo, quítala en Ajustes → Asistencia inteligente. En Huawei, el botón de encendido mantenido lo controla el sistema.'
            : 'Elige PyroHorns en «Asistente digital» (Apps predeterminadas) para usar el gesto de asistente. Toca para abrir los ajustes. En Huawei, el botón de encendido mantenido lo controla EMUI.'
        }
        onPress={() => openAssistantSettings()}
      />
      {state.voice !== 'unavailable' ? (
        <Item
          icon="mic"
          title={voiceAccessText(state.voice).title}
          subtitle={voiceAccessText(state.voice).subtitle}
          onPress={() => (state.voice === 'installed' ? undefined : installVoiceAccessFlow())}
        />
      ) : null}
      <Item
        icon="sliders"
        title="Que la batería no lo cierre"
        subtitle={
          state.battery
            ? 'Listo: el ahorro de batería no cierra PyroHorns. Falta, solo en Huawei, «Inicio de aplicaciones» → gestionar a mano y activar las tres opciones.'
            : 'Toca y permite «Ignorar la optimización de batería». Después, en Huawei, «Seguir en segundo plano» (más abajo).'
        }
        onPress={() => {
          if (!requestIgnoreBatteryOptimizations()) openBackgroundSettings('battery');
        }}
      />
    </>
  );
}

/** P108: cierre automático por inactividad (15 / 20 / 30 / Nunca). El lado nativo guarda su copia y hace el cierre. */
function AutoCloseControl() {
  const minutes = useSettings((s) => s.autoCloseMinutes);
  const setMinutes = useSettings((s) => s.setAutoCloseMinutes);
  const value = normalizeAutoClose(minutes);
  return (
    <Item icon="sliders" title="Cierre automático" subtitle={autoCloseText(value)}>
      <View style={{ marginTop: 10, gap: 8 }}>
        <Chips values={AUTO_CLOSE_OPTIONS} value={String(value) as (typeof AUTO_CLOSE_OPTIONS)[number]['id']} onPick={(id) => setMinutes(normalizeAutoClose(id))} />
        <T size={12} tone="muted">
          Con algo en marcha (Taller, bibliotecas, Fotos pro, descargas, servidores de modelos, terminal, LocalSend o transmisión) no se cierra y sigue con el teléfono bloqueado, hasta que termine o toques «Cerrar» en el aviso. Android o Huawei aún pueden cerrarla si falta memoria o por ahorro de batería: en Huawei, «Inicio de aplicaciones» → gestionar a mano (ver arriba) lo evita casi siempre.
        </T>
      </View>
    </Item>
  );
}

/** P56: confirma en el Reloj las alarmas que pides. Lo enciende el usuario en Accesibilidad. */
function AlarmControl() {
  const [enabled, setEnabled] = useState(() => a11yEnabled());
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setEnabled(a11yEnabled()));
    return () => sub.remove();
  }, []);
  return (
    <Item
      icon="check"
      title="Alarmas sin tocar nada"
      subtitle={
        enabled
          ? 'Encendido: confirma en el Reloj las alarmas que pides.'
          : 'Apagado. Toca y enciende «PyroHorns · alarmas» en Accesibilidad (en «Servicios instalados» o «descargados»).'
      }
      onPress={() => openAccessibilitySettings()}
      end={enabled ? <PlasmaTag>Listo</PlasmaTag> : undefined}
    />
  );
}

/** Crear, cambiar o quitar la contraseña de copia (duda 1-b). Solo se pide al restaurar. */
function BackupPasswordDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { toast } = useToast();
  const { backupSet, setBackupPassword, clearBackupPassword } = useBoot();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const mismatch = pw2.length > 0 && pw !== pw2;
  const canSave = pw.length > 0 && pw === pw2 && !busy;

  const close = () => {
    setPw('');
    setPw2('');
    onOpenChange(false);
  };

  const run = async (op: () => Promise<void>, ok: string) => {
    setBusy(true);
    try {
      await op();
      toast.show({ variant: 'success', label: ok });
      close();
    } catch (e) {
      toast.show({ variant: 'danger', label: 'No se pudo guardar', description: errorSummary(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog isOpen={open} onOpenChange={(v) => (v ? onOpenChange(true) : close())}>
      <Dialog.Portal>
        <Dialog.Overlay />
        <Dialog.Content>
          <Dialog.Title>{backupSet ? 'Cambiar contraseña de copia' : 'Contraseña de copia'}</Dialog.Title>
          <Dialog.Description style={{ textAlign: 'justify' }}>
            Protege la clave de tus conversaciones dentro de la copia de seguridad de Android. Solo se pide al restaurar
            una copia en otro móvil o tras reinstalar.
          </Dialog.Description>
          <View style={{ gap: 10, marginTop: 12 }}>
            <Input
              placeholder="Contraseña de copia"
              value={pw}
              onChangeText={setPw}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Contraseña de copia"
            />
            <Input
              placeholder="Repite la contraseña"
              value={pw2}
              onChangeText={setPw2}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              onSubmitEditing={() => canSave && void run(() => setBackupPassword(pw), 'Contraseña de copia guardada')}
              accessibilityLabel="Repite la contraseña de copia"
            />
            {mismatch && (
              <T size={13} tone="error">
                Las contraseñas no coinciden.
              </T>
            )}
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
            {backupSet && (
              <Button variant="ghost" isDisabled={busy} onPress={() => void run(clearBackupPassword, 'Contraseña de copia quitada')}>
                <Button.Label>Quitar</Button.Label>
              </Button>
            )}
            <Button variant="ghost" onPress={close}>
              <Button.Label>Cancelar</Button.Label>
            </Button>
            <Button isDisabled={!canSave} onPress={() => void run(() => setBackupPassword(pw), 'Contraseña de copia guardada')}>
              <Button.Label>Guardar</Button.Label>
            </Button>
          </View>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog>
  );
}

const ASSISTANT_MODES = [
  { id: 'auto', title: 'Automático', subtitle: 'Hace lo que pides (notas, tareas, calendario, alarmas) y deja un botón para deshacer' },
  { id: 'tap', title: 'Confirmar con un toque', subtitle: 'Muestra lo que va a hacer y espera a que toques «Hacer»' },
  { id: 'off', title: 'Apagado', subtitle: 'No anota ni agenda nada' },
] as const;

export default function SettingsScreen() {
  return desktop ? <DesktopSettings /> : <Settings />;
}

function Settings() {
  const pal = usePalette();
  const { toast } = useToast();
  const scheme = useSettings((s) => s.scheme);
  const theme = useTheme();
  const setThemeId = useSettings((s) => s.setThemeId);
  const modelIcons = useSettings((s) => s.modelIcons);
  const setModelIcons = useSettings((s) => s.setModelIcons);
  const toggleScheme = useSettings((s) => s.toggleScheme);
  const uiFontScale = useSettings((s) => s.uiFontScale);
  const codeFontScale = useSettings((s) => s.codeFontScale);
  const setUiFontScale = useSettings((s) => s.setUiFontScale);
  const setCodeFontScale = useSettings((s) => s.setCodeFontScale);
  const processLog = useSettings((s) => s.processLog);
  const setProcessLog = useSettings((s) => s.setProcessLog);
  const autoArchive = useSettings((s) => s.autoArchive);
  const autoArchiveDays = useSettings((s) => s.autoArchiveDays);
  const setAutoArchive = useSettings((s) => s.setAutoArchive);
  const setAutoArchiveDays = useSettings((s) => s.setAutoArchiveDays);
  const limitActiveChats = useSettings((s) => s.limitActiveChats);
  const maxActiveChats = useSettings((s) => s.maxActiveChats);
  const setLimitActiveChats = useSettings((s) => s.setLimitActiveChats);
  const setMaxActiveChats = useSettings((s) => s.setMaxActiveChats);
  const removeAll = useChat((s) => s.removeAll);
  const assistant = useSettings((s) => s.assistant);
  const setAssistant = useSettings((s) => s.setAssistant);
  const backupSupported = useBoot((s) => s.backupSupported);
  const backupSet = useBoot((s) => s.backupSet);
  const [backupOpen, setBackupOpen] = useState(false);
  const voiceReply = useSettings((s) => s.voiceReply);
  const setVoiceReply = useSettings((s) => s.setVoiceReply);
  const [voiceInstalled, setVoiceInstalled] = useState(() => voiceModelInstalled());
  const [installingVoice, setInstallingVoice] = useState(false);
  const installVoice = async () => {
    setInstallingVoice(true);
    toast.show({ label: 'Descargando la voz…', description: `Unos ${VOICE_MODEL.megabytes} MB. No cierres la app.` });
    try {
      await installVoiceModel();
      setVoiceInstalled(true);
      toast.show({ variant: 'success', label: 'Voz instalada: funciona sin conexión' });
    } catch (e) {
      toast.show({ variant: 'danger', label: 'No se pudo instalar la voz', description: errorSummary(e) });
    } finally {
      setInstallingVoice(false);
    }
  };
  const testVoice = async () => {
    if (!chosenAppVoice() && !(await spanishVoiceAvailable())) {
      toast.show({ label: 'Sin voz en español', description: 'Instala una voz en español en Ajustes del teléfono → Texto a voz.' });
    }
    speakText('Hola, soy PyroHorns. Puedo ayudarte también con la voz.');
  };
  // Un grupo abierto a la vez: se dibuja solo lo que se mira.
  // «Mi perfil» abre Ajustes ya desplegado en la sección que enlaza (voz, datos).
  const { section: wanted } = useLocalSearchParams<{ section?: string }>();
  const [section, setSection] = useState<string | null>(wanted ?? null);
  const toggle = (key: string) => setSection((s) => (s === key ? null : key));

  return (
    <Screen tabs>
      <BackHeader title="Ajustes" subtitle="Todo en tu teléfono, cifrado y sin nube" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 40 }}>
        {/* Presentación y accesos rápidos (pedido del usuario: estilo premium, cristal satinado como Apple). */}
        <Glass raised fire style={{ borderRadius: 28, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Mascot size={58} />
          <View style={{ flex: 1, gap: 2 }}>
            <T weight="bold" size={20}>
              PyroHorns
            </T>
            <T size={12} tone="muted" numberOfLines={2}>
              {APP_BUILD}
            </T>
          </View>
        </Glass>
        <SectionLabel>Acceso rápido</SectionLabel>
        <Group>
          <Item first icon="lock" title="Inicio de sesión" subtitle="GitHub, Claude, ChatGPT, nubes, correo y llaves: una sola vez para toda la app" onPress={() => router.push('/inicio-sesion')} />
          <Item icon="folder" title="Mis repositorios de GitHub" subtitle="Clonar todos o solo los que elijas en el Taller" onPress={() => router.push('/mis-repos')} />
        </Group>
        <SectionLabel>Agentes y proveedores</SectionLabel>
        <Group>
          <Item first icon="chip" title="Agentes del Taller" subtitle="Versión y actualizaciones de Codex, OpenCode y Antigravity" onPress={() => router.push('/agentes-cli')} />
          <Item icon="chip" title="Elegir agente" subtitle="Guía para instalar, entrar y usar cada agente del Taller" onPress={() => router.push('/elegir-agente')} />
          <Item icon="chip" title="Metodología" subtitle="Mapa del proyecto, Understand Anything y proxy para todos los agentes" onPress={() => router.push('/metodologia')} />
          <Item icon="chip" title="Servidores de modelos" subtitle="llama.cpp y Ollama en el teléfono" onPress={() => router.push('/servidores-modelos')} />
          <Item icon="chip" title="Proveedores de OpenCode" subtitle="Claves y cuentas para modelos de pago" onPress={() => router.push('/opencode-proveedores')} />
          <Item icon="chip" title="Servidores MCP" subtitle="Herramientas externas para Claude Code" onPress={() => router.push('/mcp-servidores')} />
        </Group>
        <SectionLabel>Configuración</SectionLabel>
        <Collapsible title="Voz y asistente" detail="Dictado, voz alta, acciones y alarmas" tile={<Tile3D emoji="🎙️" size={38} />} open={section === 'voz'} onToggle={() => toggle('voz')}>
        <Group>
          <Item
            first
            icon="spark"
            title="Dictado sin conexión"
            subtitle={voiceInstalled ? 'Instalada · funciona sin conexión' : `Falta · descarga única de ${VOICE_MODEL.megabytes} MB, verificada`}
            onPress={installingVoice || voiceInstalled ? undefined : () => void installVoice()}
            end={voiceInstalled ? <PlasmaTag>Lista</PlasmaTag> : undefined}
          />
          <Item
            icon="sliders"
            title="Responder en voz alta"
            subtitle="Si envías algo dictado, el asistente contesta también en voz"
            onPress={() => setVoiceReply(!voiceReply)}
            end={<Switch isSelected={voiceReply} onSelectedChange={setVoiceReply} />}
          />
          <Item icon="chat" title="Probar la voz" subtitle="Lee una frase con la voz elegida" onPress={() => void testVoice()} />
          <Item
            icon="spark"
            title="Botón en ajustes rápidos"
            subtitle="Desliza la barra de arriba → editar (lápiz) → arrastra «PyroHorns». También: mantén pulsado el icono de la app → «Hablar»."
          />
          <AssistantControl />
          <AutoCloseControl />
          <Item icon="spark" title="Rutinas" subtitle="Una frase que hace varias cosas seguidas" onPress={() => router.push('/rutinas')} />
        </Group>
        <DictationSettings />
        <VoiceSettings />
        <T size={12} tone="muted">
          En el chat, el micrófono escribe lo que dictas en el cuadro y, con el cuadro vacío, el botón de ondas abre el modo de voz. Todo se transcribe en el teléfono, sin conexión.
        </T>

        <Group>
          {ASSISTANT_MODES.map((a, i) => (
            <Item
              key={a.id}
              first={i === 0}
              icon="spark"
              title={a.title}
              subtitle={a.subtitle}
              onPress={() => setAssistant(a.id)}
              end={assistant === a.id ? <PlasmaTag>Elegido</PlasmaTag> : undefined}
            />
          ))}
        </Group>

        <Group>
          <AlarmControl />
        </Group>
        </Collapsible>
        <Collapsible title="Modelos e inteligencia" detail="Modelos, nube, modos, búsqueda, documentos y aprendizaje" tile={<Tile3D emoji="🧠" size={38} />} open={section === 'modelos'} onToggle={() => toggle('modelos')}>
        <Group>
          <Item first icon="chip" title="Modelos" subtitle="Descargar, importar y elegir" onPress={() => router.push('/models')} />
          <Item icon="note" title="Mis documentos" subtitle="Pregunta sobre tus PDF, Word y textos" onPress={() => router.push('/documentos')} />
          <Item icon="sliders" title="Modos y habilidades" subtitle="Instrucciones de cada modo y archivos SKILL.md" onPress={() => router.push('/modos')} />
          <Item icon="cloud" title="Agente en la nube" subtitle="Claves y modelos de Gemini, NVIDIA y OpenRouter" onPress={() => router.push('/cloud')} />
          <Item icon="globe" title="Búsqueda en internet" subtitle="DuckDuckGo, Gemini o Google, y comparar" onPress={() => router.push('/search')} />
          <Item icon="spark" title="Aprendizaje" subtitle="Informe semanal, sugerencias y lo que la app ha aprendido de ti" onPress={() => router.push('/aprendizaje')} />
          <Item
            icon="spark"
            title="Bitácora de proceso"
            subtitle="Pasos breves de lo que hizo la app al responder (modelo, documentos, internet, herramientas); se guardan con el mensaje"
            onPress={() => setProcessLog(!processLog)}
            end={<Switch isSelected={processLog} onSelectedChange={setProcessLog} />}
          />
        </Group>
        </Collapsible>
        <Collapsible title="Apariencia" detail="Tema, color e iconos" tile={<Tile3D emoji="🎨" size={38} />} open={section === 'aspecto'} onToggle={() => toggle('aspecto')}>
        <Group>
          <Item
            first
            icon={scheme === 'dark' ? 'moon' : 'sun'}
            title="Tema oscuro"
            subtitle={`Grafito con acentos ${theme.label}`}
            onPress={toggleScheme}
            end={<Switch isSelected={scheme === 'dark'} onSelectedChange={toggleScheme} />}
          />
          <Item
            icon="chip"
            tile={<ModelTile id="qwen" />}
            title="Iconos de los modelos"
            subtitle={modelIcons === 'logos' ? 'Logos oficiales de cada marca' : 'Iniciales propias en el color de la marca'}
            onPress={() => setModelIcons(modelIcons === 'logos' ? 'initials' : 'logos')}
            end={<Switch isSelected={modelIcons === 'logos'} onSelectedChange={(v) => setModelIcons(v ? 'logos' : 'initials')} />}
          />
          <Item icon="palette" title="Color del tema" subtitle={`${theme.label} · toca otro para verlo en toda la app`}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 }}>
              {THEMES.map((p) => (
                <Pressable
                  key={p.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Tema ${p.label}`}
                  accessibilityState={{ selected: p.id === theme.id }}
                  onPress={() => setThemeId(p.id)}
                  style={{ alignItems: 'center', gap: 3 }}
                >
                  <View style={{ padding: 2, borderRadius: 999, borderWidth: 2, borderColor: p.id === theme.id ? pal.ink : 'transparent' }}>
                    <LinearGradient colors={p.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 34, height: 34, borderRadius: 17 }} />
                  </View>
                  <T size={9} tone="muted">{p.label}</T>
                </Pressable>
              ))}
            </View>
          </Item>
          <Item icon="chat" title="Tamaño de letra de la interfaz" subtitle="Textos, títulos y botones">
            <View style={{ marginTop: 10 }}>
              <Chips values={FONT_SIZES} value={fontSizeId(uiFontScale)} onPick={(id) => setUiFontScale(FONT_SIZE_VALUE[id])} />
            </View>
          </Item>
          <Item icon="chip" title="Tamaño de letra del código" subtitle="Bloques de código y la terminal">
            <View style={{ marginTop: 10 }}>
              <Chips values={FONT_SIZES} value={fontSizeId(codeFontScale)} onPick={(id) => setCodeFontScale(FONT_SIZE_VALUE[id])} />
            </View>
          </Item>
        </Group>

        </Collapsible>
        <Collapsible title="Automatización" detail="Tareas programadas y apps predeterminadas" tile={<Tile3D emoji="🔔" size={38} />} open={section === 'auto'} onToggle={() => toggle('auto')}>
        <Group>
          <Item first icon="tasks" title="Tareas programadas" subtitle="Un aviso a la hora; la tarea corre al tocarlo" onPress={() => router.push('/tareas')} />
          <Item icon="chat" title="Apps predeterminadas" subtitle="Notas, agenda y tareas: la del teléfono o PyroHorns" onPress={() => router.push('/defaults')} />
        </Group>
        </Collapsible>
        <Collapsible title="Sesiones" detail="Archivar conversaciones viejas solas" tile={<Tile3D emoji="🗂️" size={38} />} open={section === 'sesiones'} onToggle={() => toggle('sesiones')}>
        <Group>
          <Item
            first
            icon="tasks"
            title="Archivar chats inactivos"
            subtitle={autoArchive ? `Tras ${autoArchiveDays} días sin mensajes nuevos` : 'Apagado'}
            onPress={() => setAutoArchive(!autoArchive)}
            end={<Switch isSelected={autoArchive} onSelectedChange={setAutoArchive} />}
          />
          {autoArchive ? (
            <Item icon="calendar" title="Archivar después de">
              <View style={{ marginTop: 10 }}>
                <Chips values={ARCHIVE_DAYS.map((d) => ({ id: String(d), label: `${d} días` }))} value={String(autoArchiveDays)} onPick={(id) => setAutoArchiveDays(Number(id))} />
              </View>
            </Item>
          ) : null}
          <Item
            icon="tasks"
            title="Limitar chats activos"
            subtitle={limitActiveChats ? `Archiva los más antiguos sobre ${maxActiveChats}` : 'Apagado'}
            onPress={() => setLimitActiveChats(!limitActiveChats)}
            end={<Switch isSelected={limitActiveChats} onSelectedChange={setLimitActiveChats} />}
          />
          {limitActiveChats ? (
            <Item icon="chat" title="Máx. de chats activos">
              <View style={{ marginTop: 10 }}>
                <Chips values={ARCHIVE_LIMITS.map((n) => ({ id: String(n), label: String(n) }))} value={String(maxActiveChats)} onPick={(id) => setMaxActiveChats(Number(id))} />
              </View>
            </Item>
          ) : null}
        </Group>
        </Collapsible>
        <Collapsible title="Privacidad y datos" detail="VPN, copia de seguridad y borrar" tile={<Tile3D emoji="🔒" size={38} />} open={section === 'datos'} onToggle={() => toggle('datos')}>
        <Group>
          <Item icon="lock" title="VPN" subtitle="WireGuard: solo PyroHorns, todo el teléfono o todo menos algunas apps" onPress={() => router.push('/vpn')} />
          <Item icon="search" title="Auditoría" subtitle="Qué permisos y conexiones usa la app" onPress={() => router.push('/auditoria')} />
          <Item icon="lock" title="Privacidad de mi información" subtitle="Huella para entrar, qué usa el asistente de tu perfil y cómo borrarlo" onPress={() => router.push('/perfil-privacidad')} />
        </Group>
        {backupSupported && (
          <>
            <Group>
              <Item
                first
                icon="lock"
                title="Contraseña de copia"
                subtitle={
                  backupSet
                    ? 'Activada · se pide solo al restaurar una copia'
                    : 'Sin contraseña · la copia de Android no podrá leer tus conversaciones al restaurarla'
                }
                onPress={() => setBackupOpen(true)}
                end={backupSet ? <PlasmaTag>Activa</PlasmaTag> : undefined}
              />
            </Group>
          </>
        )}

        <Group>
          <Item
            first
            icon="trash"
            title="Borrar todas las conversaciones"
            subtitle="Solo en este dispositivo"
            onPress={() =>
              Alert.alert('¿Borrar todas las conversaciones?', 'Se pierden todas las conversaciones de este dispositivo. No se puede deshacer.', [
                { text: 'Cancelar', style: 'cancel' },
                { text: 'Borrar', style: 'destructive', onPress: () => { removeAll(); toast.show({ variant: 'success', label: 'Conversaciones borradas' }); } },
              ])
            }
          />
        </Group>
        </Collapsible>
        <Collapsible title="Sistema" detail="Segundo plano, batería, diagnóstico y rendimiento" tile={<Tile3D emoji="🩺" size={38} />} open={section === 'sistema'} onToggle={() => toggle('sistema')}>
        <Group>
          {/* P70: los dos ajustes que deciden si Huawei cierra la app en segundo plano, abiertos directamente. */}
          <Item
            icon="sliders"
            title="Seguir en segundo plano"
            subtitle="Inicio de aplicaciones: PyroHorns → gestionar a mano y activar «Ejecutar en segundo plano»"
            onPress={() => openBackgroundSettings('startup')}
          />
          <Item
            icon="sliders"
            title="Sin ahorro de batería"
            subtitle="Optimización de batería: PyroHorns → «No optimizar»"
            onPress={() => openBackgroundSettings('battery')}
          />
          <Item icon="sliders" title="Diagnóstico del motor" subtitle="Informe completo, rastros y cierres" onPress={() => router.push('/diagnostico')} />
          <Item icon="chip" title="Prueba de rendimiento" subtitle="Carga, primer token, tok/s y RAM" onPress={() => router.push('/benchmark')} />
        </Group>
        </Collapsible>
        <T size={12} tone="muted" style={{ textAlign: 'center', marginTop: 12 }}>
          {APP_BUILD} · GPL-3.0
        </T>
      </ScrollView>

      <BackupPasswordDialog open={backupOpen} onOpenChange={setBackupOpen} />
    </Screen>
  );
}
