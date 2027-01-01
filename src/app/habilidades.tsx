import { linuxRun, linuxState } from '@pyrohorns/llama/src/terminal';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Collapsible, Group, Item } from '@/components/list';
import { Chip, Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { CATALOG, installScript, removeScript, SOURCES, type CatalogSkill } from '@/data/skill-catalog';
import { estimateTokens } from '@/lib/context';
import { diag } from '@/lib/diag-log';
import { runJob } from '@/lib/linux-job';
import { errorSummary } from '@/lib/log';
import { installForChat } from '@/lib/skill-fetch';
import { READ_TOKENS_PER_SECOND } from '@/lib/skills';
import { SKILLS_STATUS_SCRIPT, agentsOf, installedCount, parseSkillStatus, type SkillStatus } from '@/lib/skill-status';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';

const ALL = CATALOG.flatMap((c) => c.skills);

/** Si el trabajo no responde en este tiempo se libera la pantalla (antes los toques siguientes se ignoraban sin avisar). */
const DEADLINE_MS = 90_000;
class DeadlineError extends Error {}
const withDeadline = <T,>(work: Promise<T>): Promise<T> =>
  Promise.race([work, new Promise<never>((_, reject) => setTimeout(() => reject(new DeadlineError('tiempo')), DEADLINE_MS))]);

/** Habilidades: instalar en el Taller (Claude Code) o añadir al chat del teléfono. */
export default function Habilidades() {
  const [busy, setBusy] = useState<string | null>(null);
  const [installing, setInstalling] = useState(false);
  const cancelRef = useRef<(() => void) | null>(null);
  const installed = useSettings((s) => s.skills);
  /** Lo que hay en el Taller: null mientras se lee, 'no' si Debian no está o no responde (la pantalla sigue usable). */
  const [workshop, setWorkshop] = useState<SkillStatus | 'no' | null>(null);

  // Solo lectura, con tiempo máximo: no instala ni cambia carpetas.
  const readStatus = (alive: () => boolean = () => true) => {
    if (Platform.OS !== 'android' || !linuxState('debian').installed) {
      setWorkshop('no');
      return;
    }
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('sin respuesta')), 15000));
    Promise.race([linuxRun(SKILLS_STATUS_SCRIPT, false, 10), timeout])
      .then((out) => alive() && setWorkshop(parseSkillStatus(out)))
      .catch(() => alive() && setWorkshop('no'));
  };
  useEffect(() => {
    let live = true;
    readStatus(() => live);
    return () => {
      live = false;
    };
  }, []);
  const status = workshop && workshop !== 'no' ? workshop : null;

  /** Se instala aquí mismo y se dice cómo fue: antes se dejaba escrito en una terminal y a veces no llegaba a ejecutarse. */
  const install = async (list: CatalogSkill[], label: string) => {
    if (!linuxState('debian').installed) return Alert.alert('Falta Debian', 'Instálalo primero en Explorar → Terminal (se hace una sola vez).');
    if (installing) return Alert.alert('Espera un momento', 'Ya hay una instalación en curso.');
    setInstalling(true);
    diag('habilidades', 'taller', { cuantas: list.length });
    try {
      const { code, output } = await withDeadline(runJob(installScript(list), false, `Instalando ${label}…`, undefined, (c) => { cancelRef.current = c; }));
      diag('habilidades', 'taller_fin', { codigo: code });
      if (code === 0) Alert.alert('Instalada en el Taller', `${label}: lista para Claude Code, Codex y OpenCode.`);
      else Alert.alert('No se pudo instalar', output.split('\n').filter(Boolean).slice(-6).join('\n') || `Código ${code}.`);
    } catch (e) {
      diag('habilidades', 'fallo', { paso: 'instalar', error: e instanceof DeadlineError ? 'tiempo' : e instanceof Error ? e.name : 'desconocido' });
      Alert.alert('No se pudo instalar', e instanceof DeadlineError ? 'No terminó a tiempo: revisa la conexión y vuelve a intentarlo.' : e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setInstalling(false);
      cancelRef.current = null;
      readStatus();
    }
  };
  const uninstall = (list: CatalogSkill[], label: string) =>
    Alert.alert('Quitar del Taller', `Se borra ${label} de las carpetas de Claude Code, Codex y OpenCode (no toca el chat).`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Quitar',
        style: 'destructive',
        onPress: () => {
          if (installing) return Alert.alert('Espera un momento', 'Hay una instalación en curso.');
          setInstalling(true);
          diag('habilidades', 'quitar', { cuantas: list.length });
          withDeadline(runJob(removeScript(list), false, `Quitando ${label}…`, undefined, (c) => { cancelRef.current = c; }))
            .then(({ code }) => diag('habilidades', 'quitar_fin', { codigo: code }))
            .catch((e: unknown) => {
              diag('habilidades', 'fallo', { paso: 'quitar', error: e instanceof DeadlineError ? 'tiempo' : 'desconocido' });
              Alert.alert('No se pudo quitar', e instanceof DeadlineError ? 'No terminó a tiempo.' : errorSummary(e));
            })
            .finally(() => {
              setInstalling(false);
              cancelRef.current = null;
              readStatus();
            });
        },
      },
    ]);
  const toWorkshop = (list: CatalogSkill[], label: string) =>
    Alert.alert('Instalar en el Taller', `Descarga ${label} para Claude Code, Codex y OpenCode.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Instalar', onPress: () => void install(list, label) },
    ]);

  const toChat = async (k: CatalogSkill) => {
    if (busy) return;
    setBusy(k.name);
    try {
      const skill = await installForChat(k);
      const tokens = estimateTokens(skill.body);
      Alert.alert(
        'Añadida al chat',
        `Elígela en el chat: botón de modo → debajo del modo. El modelo lee ≈ ${tokens.toLocaleString('es-CL')} tokens (unos ${Math.max(1, Math.round(tokens / READ_TOKENS_PER_SECOND))} s más). Está en inglés y pensada para modelos grandes.`,
        [{ text: 'Cerrar', style: 'cancel' }, { text: 'Encender siempre en un modo', onPress: () => router.push('/modos') }],
      );
    } catch (e) {
      Alert.alert('No se pudo añadir', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setBusy(null);
    }
  };

  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const [ayuda, setAyuda] = useState(false);
  const [fila, setFila] = useState<string | null>(null);
  const pal = usePalette();
  const q = query.trim().toLowerCase();
  const visibles = CATALOG.filter((c) => !cat || c.label === cat).flatMap((c) => c.skills.map((k) => ({ k, c }))).filter(({ k }) => !q || `${k.what} ${k.name}`.toLowerCase().includes(q));
  const enChat = (k: CatalogSkill) => installed.some((x) => x.id === k.name);
  const enTaller = (k: CatalogSkill) => !!status && agentsOf(status, k.name).length > 0;
  const catActual = cat ? CATALOG.find((c) => c.label === cat) : null;

  return (
    <Screen>
      <BackHeader title="Habilidades" subtitle={`${ALL.length} disponibles · instrucciones expertas para tus modelos`} />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }} keyboardShouldPersistTaps="handled">
        {/* P097: manda lo que ya tienes encendido; el resto se busca y se filtra. */}
        <Glass raised fire style={{ borderRadius: 26, padding: 16, gap: 10 }}>
          <T size={11} weight="bold" tone="muted" style={{ letterSpacing: 1.4 }}>{`EN TU CHAT · ${installed.length}`}</T>
          {installed.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {installed.map((x) => (
                <Chip key={x.id} label={`✨ ${x.name}`} onPress={() => router.push('/modos')} />
              ))}
            </View>
          ) : (
            <T size={12} tone="muted">Ninguna todavía: toca «Al chat» en una habilidad.</T>
          )}
          <T size={13} weight="semibold">{`Taller: ${workshop === null ? 'leyendo…' : status ? `${installedCount(status, ALL.map((k) => k.name))} instaladas` : 'No disponible'}`}</T>
          <T size={12} tone="muted">En el Taller, Claude Code las usa enteras y solo cuando hacen falta: ahí rinden de verdad. En el chat del teléfono pesan en cada respuesta.</T>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {Platform.OS === 'android' ? <Pill primary label="Instalar todas en el Taller" icon="down" onPress={() => toWorkshop(ALL, 'todas')} /> : null}
            <Pill small label="Mis habilidades del chat" onPress={() => router.push('/modos')} />
          </View>
        </Glass>
        <Collapsible title="ℹ Cómo se usan" open={ayuda} onToggle={() => setAyuda(!ayuda)}>
          <View style={{ padding: 12, gap: 6 }}>
            <T size={12} tone="muted">{'Chat: botón de modo → habilidades → tocar una la enciende solo en esa conversación (aparece el chip «✨ nombre ✕»).'}</T>
            <T size={12} tone="muted">{'Taller: el agente las usa solo cuando la tarea coincide con su descripción, o se las pides por su nombre («usa la habilidad systematic-debugging»).'}</T>
          </View>
        </Collapsible>
        <TextInput value={query} onChangeText={setQuery} placeholder={`🔍 Buscar entre ${ALL.length} habilidades…`} placeholderTextColor={pal.muted} autoCapitalize="none" autoCorrect={false} accessibilityLabel="Buscar habilidades" style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 999, paddingHorizontal: 16, minHeight: 48, color: pal.text }} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
          <Chip label={`Todas ${ALL.length}`} soft={cat !== null} onPress={() => setCat(null)} />
          {CATALOG.map((c) => (
            <Chip key={c.label} label={`${c.emoji} ${c.label} ${c.skills.length}`} soft={cat !== c.label} onPress={() => setCat(cat === c.label ? null : c.label)} />
          ))}
        </ScrollView>
        {catActual && Platform.OS === 'android' ? (
          <View style={{ flexDirection: 'row' }}>
            <Chip label="Instalar la categoría en el Taller" onPress={() => toWorkshop(catActual.skills, `«${catActual.label}»`)} />
          </View>
        ) : null}
        {visibles.length === 0 ? <T size={13} tone="muted">Ninguna habilidad coincide.</T> : null}
        {visibles.map(({ k, c }) => {
          const abierta = fila === k.name;
          const estado = k.taller ? (enTaller(k) ? '● en el Taller' : '○ sin instalar') : enChat(k) ? '● en el chat' : '○ apagada';
          const encendida = k.taller ? enTaller(k) : enChat(k);
          return (
            <Glass key={k.name} style={{ borderRadius: 18, padding: 12, gap: 8 }}>
              <Pressable onPress={() => setFila(abierta ? null : k.name)} accessibilityRole="button" accessibilityState={{ expanded: abierta }} accessibilityLabel={`${k.what}, ${estado}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 }}>
                <T size={20}>{c.emoji}</T>
                <View style={{ flex: 1 }}>
                  <T weight="semibold" size={14} maxScale={1.3}>{k.what}</T>
                  <T size={11} tone="muted" maxScale={1.3}>{`${k.name} · ${SOURCES[k.source].license}`}</T>
                </View>
                <View style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1, borderColor: encendida ? '#3ddc97' : pal.line }}>
                  <T size={11} maxScale={1.3} style={encendida ? { color: '#3ddc97' } : undefined}>{estado}</T>
                </View>
              </Pressable>
              {abierta ? (
                <View style={{ gap: 6 }}>
                  <T size={11} tone="muted">
                    {k.taller
                      ? `Taller: ${workshop === null ? '…' : status ? (agentsOf(status, k.name).join(' y ') || 'sin instalar') : 'No disponible'} · solo en el Taller (usa Node y crea una página que se abre en la app)`
                      : `Taller: ${workshop === null ? '…' : status ? (agentsOf(status, k.name).join(' y ') || 'sin instalar') : 'No disponible'} · Chat: ${enChat(k) ? '✓' : 'no'}`}
                  </T>
                  {k.ejemplo ? <T size={12} style={{ fontStyle: 'italic' }}>{`«${k.ejemplo}»`}</T> : null}
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  {k.taller ? null : <Pill small primary={!installed.some((x) => x.id === k.name)} label={busy === k.name ? 'Bajando…' : installed.some((x) => x.id === k.name) ? '✓ En el chat' : 'Al chat'} onPress={() => void toChat(k)} />}
                  {abierta && k.ejemplo ? <Pill small label="Copiar el pedido" onPress={() => void Clipboard.setStringAsync(k.ejemplo!).then(() => Alert.notice('Copiado', 'Pégalo en el chat de un proyecto del Taller.'))} /> : null}
                  {abierta && Platform.OS === 'android' ? <Pill small label={status && agentsOf(status, k.name).length ? 'Reinstalar' : 'Al Taller'} onPress={() => toWorkshop([k], `«${k.name}»`)} /> : null}
                  {abierta && Platform.OS === 'android' && status && agentsOf(status, k.name).length ? <Pill small label="Quitar del Taller" onPress={() => uninstall([k], `«${k.name}»`)} /> : null}
              </View>
            </Glass>
          );
        })}
        <Group>
          <Item first icon="globe" title="Buscar más en skillsagentes.com" subtitle="Revisa su licencia antes de usarlas" onPress={() => void Linking.openURL('https://skillsagentes.com/')} />
        </Group>
      </ScrollView>
    </Screen>
  );
}
