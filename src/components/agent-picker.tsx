import { Button, Dialog, Switch } from 'heroui-native';
import { useState, type ReactNode, useEffect } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { MY_PC } from '@/data/my-pc';
import { MODES, modeById, modelForMode } from '@/data/agents';
import { CLOUD_COMPANIES } from '@/data/cloud-catalog';
import { CLOUD_MODELS, LOCAL_MODELS, canChat, contextTokens, modelById } from '@/data/models';
import { formatTokens } from '@/lib/context';
import { isImageModel } from '@/lib/vision';
import { activeModelId, useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';
import { Tile3D } from './icons';
import { ModeSkills } from './mode-skills';
import { ModelTile } from './model-tile';
import { Collapsible, SectionLabel } from './list';
import { T } from './text';
import { Alert } from '@/components/dialog';
import { scanUserModels } from '@/lib/user-models';

/** Emoji de cada modo (P91: mismas baldosas 3D que Ajustes). */
export const MODE_EMOJI: Record<string, string> = {
  general: '💬', plan: '🗂️', build: '🧱', code: '💻', debug: '🔍', research: '📚', fun: '🎲', automation: '⚙️', red: '🛡️', blue: '🔐',
};

/** Una opción dentro de un desplegable: baldosa, nombre y detalle; la elegida, con fondo de fuego suave. */
function OptionRow({ on, label, hint, onPress, tile }: { on: boolean; label: string; hint?: string; onPress: () => void; tile: ReactNode }) {
  const pal = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: 14,
        backgroundColor: on ? 'rgba(255,106,26,0.18)' : pressed ? pal.surface2 : 'transparent',
      })}
    >
      {tile}
      <View style={{ flex: 1, gap: 1 }}>
        <T size={14} weight={on ? 'semibold' : 'medium'} numberOfLines={1}>
          {label}
        </T>
        {hint ? (
          <T size={11} tone="muted" numberOfLines={2}>
            {hint}
          </T>
        ) : null}
      </View>
      {on ? <T size={15}>✓</T> : null}
    </Pressable>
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
}: {
  name: string;
  note: string;
  models: { id: string; name: string }[];
  active: string | null;
  onPick: (id: string | null) => void;
  open: boolean;
  onToggle: () => void;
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
        <OptionRow key={m.id} tile={<ModelTile id={m.id} size={30} />} label={m.name} on={active === m.id} onPress={() => onPick(active === m.id ? null : m.id)} />
      ))}
    </Collapsible>
  );
}

/** Selector de modo (que elige el modelo), interruptor Profundo y modelo manual (Avanzado). */
export function AgentPicker({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const s = useSettings();
  const current = modelById(activeModelId(s));
  const auto = modelForMode(s.mode);
  // Lo que ahorra la memoria ligera con este modelo (0: no cambia).
  const saved = current.cloud ? 0 : Math.round(((current.defaultCtx - contextTokens(current, false, true)) * current.kvKBPerToken) / 1024);
  // Nube: primero las empresas sin clave, después las que la piden; cada una con sus modelos, por orden alfabético.
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'es');
  const companies = [MY_PC, ...CLOUD_COMPANIES].map((c) => ({ c, models: CLOUD_MODELS.filter((m) => m.cloud?.provider === c.id) })).filter(
    (g) => g.models.length > 0,
  );
  const withoutKey = companies.filter((g) => g.c.keyless).sort((a, b) => byName(a.c, b.c));
  const withKey = companies.filter((g) => !g.c.keyless).sort((a, b) => byName(a.c, b.c));
  // Todo plegado, salvo donde está el modelo de la nube que ya tengas elegido.
  const [expanded, setExpanded] = useState<string[]>(() => {
    const g = companies.find((x) => x.models.some((m) => m.id === s.modelOverride));
    return g ? [g.c.keyless ? 'sin-clave' : 'con-clave', g.c.id] : [];
  });
  // P91: Modo, Profundo, modelo e imágenes también se pliegan (para ahorrar espacio); Modo empieza abierto.
  const [openMain, setOpenMain] = useState<string[]>(['modo']);
  const flip = (key: string) => setOpenMain((keys) => (keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key]));
  // Al abrir se vuelve a mirar la carpeta: lo que dejaste ahí aparece sin reiniciar.
  const [, setScanned] = useState(0);
  useEffect(() => {
    if (!open) return;
    scanUserModels();
    setScanned((n) => n + 1);
  }, [open]);
  const vision = LOCAL_MODELS.find((m) => m.id === s.visionModelId);
  const toggle = (key: string) => setExpanded((keys) => (keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key]));
  const sections = [
    { key: 'sin-clave', title: 'Nube · sin clave', hint: '', groups: withoutKey },
    { key: 'con-clave', title: 'Nube · con clave', hint: ' · la clave se pone en Ajustes → Agente en la nube', groups: withKey },
  ];
  // La lista se desplaza dentro del diálogo: altura según la pantalla (con la fija de 480 px el botón «Listo» tapaba los modelos).
  const { height } = useWindowDimensions();
  return (
    <Dialog isOpen={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay />
        <Dialog.Content>
          <Dialog.Close />
          <Dialog.Title>Agente</Dialog.Title>
          <ScrollView
            style={{ maxHeight: Math.max(240, height * 0.5) }}
            contentContainerStyle={{ gap: 8, paddingTop: 4, paddingBottom: 8 }}
            nestedScrollEnabled
            showsVerticalScrollIndicator
          >
            <Collapsible
              tile={<Tile3D emoji={MODE_EMOJI[s.mode] ?? '💬'} size={40} />}
              title="Modo"
              detail={`${modeById(s.mode).label} · usa ${auto.name}`}
              open={openMain.includes('modo')}
              onToggle={() => flip('modo')}
            >
              {MODES.map((m) => (
                <View key={m.id}>
                <OptionRow
                  tile={<Tile3D emoji={MODE_EMOJI[m.id] ?? '💬'} size={30} />}
                  label={m.label}
                  hint={m.hint}
                  on={s.mode === m.id}
                  onPress={() => {
                    // S13: la primera vez que se abre Red Cyber se acepta el uso responsable.
                    if (m.id !== 'red' || s.redAccepted) return s.setMode(m.id);
                    Alert.alert('Red Cyber: uso responsable', 'Es para pruebas autorizadas: sistemas propios, con permiso del dueño o retos CTF. Úsalo solo así.', [
                      { text: 'Cancelar', style: 'cancel' },
                      {
                        text: 'Acepto',
                        onPress: () => {
                          s.acceptRed();
                          s.setMode(m.id);
                        },
                      },
                    ]);
                  }}
                />
                {s.mode === m.id ? <ModeSkills mode={m.id} /> : null}
                </View>
              ))}
            </Collapsible>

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
                {saved ? 'Al cambiar, el modelo se vuelve a cargar.' : `Con ${current.name} no cambia nada: su memoria ya es corta o va en la nube.`}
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
              tile={<ModelTile id={current.id} size={40} />}
              title="Avanzado · modelo"
              detail={s.modelOverride === null ? `Automático (${auto.name})` : current.name}
              open={openMain.includes('modelo')}
              onToggle={() => flip('modelo')}
            >
              <OptionRow tile={<Tile3D emoji="✨" size={30} />} label="Automático" hint={`El del modo: ${auto.name}`} on={s.modelOverride === null} onPress={() => s.setModelOverride(null)} />
              {LOCAL_MODELS.filter((m) => canChat(m) && !isImageModel(m)).map((m) => (
                <OptionRow
                  key={m.id}
                  tile={<ModelTile id={m.id} size={30} />}
                  label={m.name}
                  hint={m.optional ? 'opcional' : undefined}
                  on={s.modelOverride === m.id}
                  onPress={() => s.setModelOverride(m.id)}
                />
              ))}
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

            <SectionLabel>Nube</SectionLabel>
            {sections.map((section) => {
              const chosen = section.groups.flatMap((g) => g.models).find((m) => m.id === s.modelOverride);
              return (
                <Collapsible
                  key={section.key}
                  tile={<Tile3D emoji={section.key === 'sin-clave' ? '☁️' : '🔑'} size={40} />}
                  title={section.title}
                  detail={
                    chosen
                      ? `Elegido: ${chosen.name}`
                      : `${section.groups.length} ${section.groups.length === 1 ? 'empresa' : 'empresas'}${section.hint}`
                  }
                  open={expanded.includes(section.key)}
                  onToggle={() => toggle(section.key)}
                >
                  {section.groups.map((g) => (
                    <CloudGroup
                      key={g.c.id}
                      name={g.c.name}
                      note={g.c.free}
                      models={g.models}
                      active={s.modelOverride}
                      onPick={s.setModelOverride}
                      open={expanded.includes(g.c.id)}
                      onToggle={() => toggle(g.c.id)}
                    />
                  ))}
                </Collapsible>
              );
            })}
          </ScrollView>
          <Button className="mt-4" onPress={() => onOpenChange(false)}>
            <Button.Label>Listo</Button.Label>
          </Button>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog>
  );
}
