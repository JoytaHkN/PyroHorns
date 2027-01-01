import { linuxRun, linuxState } from '@pyrohorns/llama/src/terminal';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, Platform, ScrollView, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Collapsible, Group, Item, SectionLabel } from '@/components/list';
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

const ALL = CATALOG.flatMap((c) => c.skills);

/** Si el trabajo no responde en este tiempo se libera la pantalla (antes los toques siguientes se ignoraban sin avisar). */
const DEADLINE_MS = 90_000;
class DeadlineError extends Error {}
const withDeadline = <T,>(work: Promise<T>): Promise<T> =>
  Promise.race([work, new Promise<never>((_, reject) => setTimeout(() => reject(new DeadlineError('tiempo')), DEADLINE_MS))]);

/** Habilidades: instalar en el Taller (Claude Code) o añadir al chat del teléfono. */
export default function Habilidades() {
  const [open, setOpen] = useState<string | null>(null);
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

  return (
    <Screen>
      <BackHeader title="Habilidades" subtitle="Instrucciones expertas para tus modelos" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
        <Glass raised fire style={{ borderRadius: 24, padding: 16, gap: 8 }}>
          <T weight="semibold">{`${ALL.length} habilidades disponibles`}</T>
          <T size={13} weight="semibold">{`Taller: ${workshop === null ? 'leyendo…' : status ? installedCount(status, ALL.map((k) => k.name)) : 'No disponible'} · Chat: ${installed.length}`}</T>
          <T size={13} tone="muted">En el Taller, Claude Code las usa enteras y solo cuando hacen falta: ahí rinden de verdad. En el chat del teléfono pesan en cada respuesta.</T>
          {Platform.OS === 'android' ? (
            <View style={{ flexDirection: 'row' }}>
              <Pill primary label="Instalar todas en el Taller" icon="down" onPress={() => toWorkshop(ALL, 'todas')} />
            </View>
          ) : null}
        </Glass>
        <Glass style={{ borderRadius: 20, padding: 14, gap: 6 }}>
          <T weight="semibold" size={14}>Cómo se usan</T>
          <T size={12} tone="muted">{'Chat: botón de modo → habilidades → tocar una la enciende solo en esa conversación (aparece el chip «✨ nombre ✕»).'}</T>
          <T size={12} tone="muted">{'Taller: el agente las usa solo cuando la tarea coincide con su descripción, o se las pides por su nombre («usa la habilidad systematic-debugging»).'}</T>
        </Glass>
        <Group>
          <Item first icon="spark" title="Mis habilidades del chat" subtitle={installed.length ? `${installed.length} añadidas` : 'Ninguna todavía'} onPress={() => router.push('/modos')} />
        </Group>
        <SectionLabel>Por categoría</SectionLabel>
        {CATALOG.map((c) => (
          <Collapsible key={c.label} title={`${c.emoji} ${c.label}`} detail={`${c.skills.length} habilidades`} open={open === c.label} onToggle={() => setOpen(open === c.label ? null : c.label)}>
            {Platform.OS === 'android' ? (
              <View style={{ flexDirection: 'row' }}>
                <Chip label="Instalar la categoría en el Taller" onPress={() => toWorkshop(c.skills, `«${c.label}»`)} />
              </View>
            ) : null}
            {c.skills.map((k) => (
              <Glass key={k.name} style={{ borderRadius: 16, padding: 12, gap: 6 }}>
                <T weight="semibold" size={14}>{k.what}</T>
                <T size={11} tone="muted">{`${k.name} · ${SOURCES[k.source].license}`}</T>
                <T size={11} tone="muted">
                  {k.taller
                    ? `Taller: ${workshop === null ? '…' : status ? (agentsOf(status, k.name).join(' y ') || 'sin instalar') : 'No disponible'} · solo en el Taller (usa Node y crea una página que se abre en la app)`
                    : `Taller: ${workshop === null ? '…' : status ? (agentsOf(status, k.name).join(' y ') || 'sin instalar') : 'No disponible'} · Chat: ${installed.some((x) => x.id === k.name) ? '✓' : 'no'}`}
                </T>
                {k.ejemplo ? <T size={12} style={{ fontStyle: 'italic' }}>{`«${k.ejemplo}»`}</T> : null}
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  {k.taller ? null : <Pill small primary={!installed.some((x) => x.id === k.name)} label={busy === k.name ? 'Bajando…' : installed.some((x) => x.id === k.name) ? '✓ En el chat' : 'Al chat'} onPress={() => void toChat(k)} />}
                  {k.ejemplo ? <Pill small label="Copiar el pedido" onPress={() => void Clipboard.setStringAsync(k.ejemplo!).then(() => Alert.notice('Copiado', 'Pégalo en el chat de un proyecto del Taller.'))} /> : null}
                  {Platform.OS === 'android' ? <Pill small label={status && agentsOf(status, k.name).length ? 'Reinstalar' : 'Al Taller'} onPress={() => toWorkshop([k], `«${k.name}»`)} /> : null}
                  {Platform.OS === 'android' && status && agentsOf(status, k.name).length ? <Pill small label="Quitar del Taller" onPress={() => uninstall([k], `«${k.name}»`)} /> : null}
                </View>
              </Glass>
            ))}
          </Collapsible>
        ))}
        <Group>
          <Item first icon="globe" title="Buscar más en skillsagentes.com" subtitle="Revisa su licencia antes de usarlas" onPress={() => void Linking.openURL('https://skillsagentes.com/')} />
        </Group>
      </ScrollView>
    </Screen>
  );
}
