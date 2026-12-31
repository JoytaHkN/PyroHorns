/** El «Apunte maestro» de una asignatura dentro de su tarjeta: estado, avisos de cambios entre clases y complemento de internet. */
import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Markdown } from '@/components/markdown';
import { Chip } from '@/components/premium';
import { T } from '@/components/text';
import type { Subject } from '@/data/ciber';
import { nextClass, type MasterState } from '@/lib/apunte-maestro';
import { activateOpenCode, complementWeb, integrate, newMaterialText, pickMasterModel, type ModelPick } from '@/lib/apunte-run';
import { errorSummary } from '@/lib/log';
import { useApuntes } from '@/store/apuntes';
import { useChat } from '@/store/chat';
import { Spinner } from '@/components/spinner';
import { ModeloEstudio } from '@/components/estudio/modelo-estudio';

const ask = (title: string, message: string, yes: string): Promise<boolean> =>
  new Promise((resolve) => Alert.alert(title, message, [{ text: 'Ahora no', style: 'cancel', onPress: () => resolve(false) }, { text: yes, onPress: () => resolve(true) }], { onDismiss: () => resolve(false) }));

/** Un modelo de la nube sin clave; si no hay, ofrece encender el servidor de OpenCode. */
async function choose(subject: string): Promise<Extract<ModelPick, { ok: true }> | null> {
  let pick = await pickMasterModel(subject);
  if (!pick.ok && pick.need === 'opencode') {
    if (!(await ask('Activar OpenCode', `${pick.why}\n\n¿Lo enciendo ahora? (puede tardar medio minuto)`, 'Activar'))) return null;
    await activateOpenCode();
    pick = await pickMasterModel(subject);
  }
  if (!pick.ok) {
    Alert.alert('Apunte maestro', pick.why);
    return null;
  }
  return pick;
}

export function useApunte(subject: Subject) {
  const state = useApuntes((s) => s.bySubject[subject.name]);
  const [busy, setBusy] = useState<string | null>(null);
  const [clase, setClase] = useState<number | null>(null);
  const stop = useRef<AbortController | null>(null);
  const pendingDocs = useChat((s) => s.docs.filter((d) => d.library === subject.name && d.scope === 'notebook' && d.source !== 'apunte-maestro' && !(state?.integrated ?? []).includes(d.id)).length);
  const chosen = clase ?? nextClass(state);

  /** Integra lo que falta y, con `web`, lo complementa con internet. Solo corre con conexión y nunca sin avisar. */
  const arm = useCallback(
    async (web: boolean, auto = false) => {
      if (busy) return;
      setBusy('Eligiendo el modelo para estudiar…');
      stop.current = new AbortController();
      try {
        const pick = await choose(subject.name);
        if (!pick) return;
        const lines: string[] = [];
        const fresh = await newMaterialText(subject.name);
        if (fresh.text) lines.push(await integrate({ subject: subject.name, topics: subject.topics, clase: chosen, material: fresh.text, ids: fresh.ids, pick, status: setBusy, signal: stop.current.signal }));
        if (web && !stop.current.signal.aborted) lines.push(await complementWeb({ subject: subject.name, topics: subject.topics, pick, status: setBusy, signal: stop.current.signal }));
        setClase(null);
        if (!auto || lines.length) Alert.alert('Apunte maestro', lines.join('\n') || 'No hay material nuevo que integrar.');
      } catch (e) {
        Alert.alert('No se pudo armar el apunte', e instanceof Error ? e.message : errorSummary(e));
      } finally {
        setBusy(null);
      }
    },
    [busy, chosen, subject],
  );
  return { state, busy, clase: chosen, setClase, pendingDocs, arm, stop: () => stop.current?.abort(), nombre: subject.name };
}

export function ApuntePanel({ api }: { api: ReturnType<typeof useApunte> }) {
  const { state, busy, pendingDocs } = api;
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState<number | null>(null);
  const last = state?.versions[state.versions.length - 1];
  const shown = state?.versions.find((v) => v.v === (version ?? last?.v)) ?? last;
  if (!last && !pendingDocs && !busy) return null;
  return (
    <Glass style={{ borderRadius: 16, padding: 10, gap: 8 }}>
      <T weight="semibold" size={14}>{`🧩 Apunte maestro${last ? ` · v${last.v} · ${last.clase}` : ''}`}</T>
      <ModeloEstudio nombre={api.nombre} />
      <T size={12} tone="muted">
        {last
          ? 'Une todas tus clases en un solo apunte. Si una clase nueva corrige a una anterior, queda lo más reciente y te lo aviso aquí.'
          : 'Aún no hay apunte: se arma con el material que subas, sin inventar nada.'}
      </T>
      {busy ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Spinner size="small" />
          <T size={12} style={{ flex: 1 }}>{busy}</T>
          <Chip label="Detener" soft onPress={api.stop} />
        </View>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {pendingDocs ? <Chip label={`🧩 Armar con ${pendingDocs} archivo(s) nuevo(s)`} onPress={() => void api.arm(true)} /> : null}
          {last ? <Chip label="🌐 Complementar con internet" soft onPress={() => void api.arm(true)} /> : null}
          {last ? <Chip label={open ? 'Ocultar apunte' : 'Ver apunte'} soft onPress={() => setOpen((v) => !v)} /> : null}
        </View>
      )}
      {last?.warnings.length ? (
        <View style={{ gap: 3 }}>
          <T size={12} weight="semibold">⚠️ Cambios entre clases</T>
          {last.warnings.slice(0, 6).map((w, i) => <T key={i} size={12}>{`• ${w}`}</T>)}
        </View>
      ) : last ? (
        <T size={12} tone="muted">✓ Sin contradicciones entre tus clases.</T>
      ) : null}
      {open && shown ? (
        <View style={{ gap: 6 }}>
          {state && state.versions.length > 1 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {state.versions.map((v) => <Chip key={v.v} label={`v${v.v}`} soft={v.v !== shown.v} onPress={() => setVersion(v.v)} />)}
            </View>
          ) : null}
          <Markdown text={shown.text} />
          <WebExtra state={state} />
        </View>
      ) : null}
    </Glass>
  );
}

function WebExtra({ state }: { state: MasterState | undefined }) {
  if (!state?.web?.text) return null;
  return (
    <Glass style={{ borderRadius: 14, padding: 10, gap: 4 }}>
      <T size={12} weight="semibold">🌐 Complemento de internet (no es de tu material)</T>
      <Markdown text={state.web.text} />
      {state.web.links.slice(0, 4).map((l) => <T key={l.url} size={11} tone="muted" selectable>{`${l.title} — ${l.url}`}</T>)}
    </Glass>
  );
}
