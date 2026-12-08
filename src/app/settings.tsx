import { a11yEnabled, openAccessibilitySettings, openBackgroundSettings } from '@pyrohorns/llama';
import { router } from 'expo-router';
import { ModelTile } from '@/components/model-tile';
import { Button, Dialog, Input, Switch, useToast } from 'heroui-native';
import { useEffect, useState } from 'react';
import { AppState, Pressable, ScrollView, View } from 'react-native';
import { Group, Item, PlasmaTag, SectionLabel } from '@/components/list';
import { openFiles } from '@/lib/files-app';
import { PlasmaGradient } from '@/components/plasma';
import { Glass } from '@/components/glass';
import { Mascot } from '@/components/mascot';
import { QuickTile } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { DictationSettings } from '@/components/dictation-settings';
import { ProfileSettings } from '@/components/profile-settings';
import { VoiceSettings } from '@/components/voice-settings';
import { APP_BUILD } from '@/lib/app-build';
import { errorSummary } from '@/lib/log';
import { chosenAppVoice, spanishVoiceAvailable, speakText } from '@/lib/voice/speak';
import { VOICE_MODEL, installVoiceModel, voiceModelInstalled } from '@/lib/voice/model';
import { useBoot } from '@/store/boot';
import { useChat } from '@/store/chat';
import { useSettings } from '@/store/settings';
import { themePresets } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';
import { openAssistantSettings } from '@pyrohorns/llama';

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
          <Dialog.Description>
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
              <T size={13} style={{ color: '#E5484D' }}>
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

export default function Settings() {
  const pal = usePalette();
  const { toast } = useToast();
  const scheme = useSettings((s) => s.scheme);
  const modelIcons = useSettings((s) => s.modelIcons);
  const setModelIcons = useSettings((s) => s.setModelIcons);
  const toggleScheme = useSettings((s) => s.toggleScheme);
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
  const soon = (what: string, phase: string) => () => toast.show({ label: what, description: `Llega en ${phase}.` });

  return (
    <Screen>
      <BackHeader title="Ajustes" subtitle="Todo en tu teléfono, cifrado y sin nube" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 40 }}>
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
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
          <QuickTile icon="note" label="Notas" onPress={() => router.push('/agenda')} />
          <QuickTile icon="calendar" label="Agenda" onPress={() => router.push('/events')} />
          <QuickTile icon="folder" label="Archivos" onPress={() => openFiles()} />
          <QuickTile icon="chip" label="Modelos" onPress={() => router.push('/models')} />
        </View>
        <SectionLabel>Apariencia</SectionLabel>
        <Group>
          <Item
            first
            icon={scheme === 'dark' ? 'moon' : 'sun'}
            title="Tema oscuro"
            subtitle="Grafito con acentos Plasma"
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
          <Item icon="palette" title="Color del tema" subtitle="Plasma, vista previa en vivo" end={<PlasmaTag>Nuevo</PlasmaTag>}>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
              {themePresets.map((p, i) => (
                <Pressable
                  key={p.id}
                  accessibilityLabel={p.label}
                  onPress={i === 0 ? undefined : soon(`Tema ${p.label}`, 'una próxima versión')}
                  style={{
                    padding: 2,
                    borderRadius: 999,
                    borderWidth: 2,
                    borderColor: i === 0 ? pal.ink : 'transparent',
                  }}
                >
                  {i === 0 ? (
                    <PlasmaGradient style={{ width: 28, height: 28, borderRadius: 14 }} />
                  ) : (
                    <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: p.colors[0] }} />
                  )}
                </Pressable>
              ))}
            </View>
          </Item>
        </Group>

        <SectionLabel>Servicios</SectionLabel>
        <Group>
          <Item first icon="tasks" title="Tareas programadas" subtitle="Un aviso a la hora; la tarea corre al tocarlo" onPress={() => router.push('/tareas')} />
          <Item icon="note" title="Mis documentos" subtitle="Pregunta sobre tus PDF, Word y textos" onPress={() => router.push('/documentos')} />
          <Item icon="sliders" title="Instrucciones de los modos" subtitle="Qué se le pide al modelo en cada modo" onPress={() => router.push('/modos')} />
          <Item icon="cloud" title="Agente en la nube" subtitle="Claves y modelos de NVIDIA y OpenRouter" onPress={() => router.push('/cloud')} />
          <Item icon="chat" title="Apps predeterminadas" subtitle="Notas, agenda y tareas: la del teléfono o PyroHorns" onPress={() => router.push('/defaults')} />
          <Item icon="globe" title="Búsqueda en internet" subtitle="DuckDuckGo, Gemini o Google, y comparar" onPress={() => router.push('/search')} />
          <Item icon="sliders" title="Diagnóstico del motor" subtitle="Informe completo, rastros y cierres" onPress={() => router.push('/diagnostico')} />
          <Item icon="lock" title="VPN" subtitle="WireGuard: solo PyroHorns, todo el teléfono o todo menos algunas apps" onPress={() => router.push('/vpn')} />
          <Item icon="spark" title="Aprendizaje" subtitle="Informe semanal, sugerencias y lo que la app ha aprendido de ti" onPress={() => router.push('/aprendizaje')} />
          <AlarmControl />
          <Item icon="chip" title="Prueba de rendimiento" subtitle="Carga, primer token, tok/s y RAM (F1.5)" onPress={() => router.push('/benchmark')} />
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
        </Group>

        <SectionLabel>Voz</SectionLabel>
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
          <Item
            icon="spark"
            title="Asistente del teléfono"
            subtitle="Para llamarlo con el gesto o botón de asistente: elige PyroHorns, si tu teléfono lo ofrece. Toca para abrir los ajustes."
            onPress={() => openAssistantSettings()}
          />
        </Group>
        <DictationSettings />
        <VoiceSettings />
        <T size={12} tone="muted">
          En el chat, el micrófono escribe lo que dictas en el cuadro y, con el cuadro vacío, el botón de ondas abre el modo de voz. Todo se transcribe en el teléfono, sin conexión.
        </T>

        <SectionLabel>Asistente</SectionLabel>
        <ProfileSettings />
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

        <SectionLabel>Respuestas</SectionLabel>
        <Group>
          <Item first icon="spark" title="Prompts de sistema" subtitle="Crear y gestionar instrucciones" onPress={soon('Prompts de sistema', 'F3')} />
          <Item icon="sliders" title="Generación" subtitle="Parámetros del modelo" onPress={soon('Parámetros de generación', 'F2')} />
          <Item icon="chip" title="Contexto" subtitle="Gestión de contexto" onPress={soon('Gestión de contexto', 'F2')} />
        </Group>

        {backupSupported && (
          <>
            <SectionLabel>Copia de seguridad</SectionLabel>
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

        <SectionLabel>Datos</SectionLabel>
        <Group>
          <Item
            first
            icon="trash"
            title="Borrar todas las conversaciones"
            subtitle="Solo en este dispositivo"
            onLongPress={() => {
              removeAll();
              toast.show({ variant: 'success', label: 'Conversaciones borradas' });
            }}
            onPress={() => toast.show({ label: 'Mantén pulsado para confirmar' })}
          />
        </Group>
        <T size={12} tone="muted" style={{ textAlign: 'center', marginTop: 12 }}>
          {APP_BUILD} · GPL-3.0
        </T>
      </ScrollView>

      <BackupPasswordDialog open={backupOpen} onOpenChange={setBackupOpen} />
    </Screen>
  );
}
