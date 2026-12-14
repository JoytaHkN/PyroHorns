/** «Actualización automática»: al abrir la app se piden solos los movimientos que faltan, con Claude Code o Codex. */
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Chip, Pill } from '@/components/premium';
import { T } from '@/components/text';
import { logLine, windowText, type AutoAgent } from '@/lib/finanzas-auto';
import { cancelFetch, fetching, syncFinanzas } from '@/lib/finanzas-sync';
import { useFinanzas } from '@/store/finanzas';
import { errorSummary } from '@/lib/log';

const NAMES: Record<AutoAgent, string> = { off: 'No', claude: 'Claude Code', codex: 'Codex' };

export function Automatica() {
  const f = useFinanzas();
  const [busy, setBusy] = useState(fetching());
  const covered = f.coveredUntil > 0;

  const run = async (full: boolean) => {
    const agent = f.autoFetch === 'off' ? 'claude' : f.autoFetch;
    if (busy) return;
    setBusy(true);
    try {
      const done = await syncFinanzas(agent, { force: true, full, auto: false });
      const added = done.reduce((n, e) => n + e.added, 0);
      const bad = done.find((e) => !e.ok);
      Alert.alert('Finanzas', bad ? `No se pudo: ${bad.note ?? 'sin respuesta'}.${added ? ` Alcanzó a traer ${added} nuevos.` : ''}` : done.length ? `${added} movimientos nuevos.` : 'No había nada que pedir ahora (o no hay Debian instalado).');
    } catch (e) {
      Alert.alert('No se pudo', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 10 }}>
      <T size={12} tone="muted">Al abrir la app, PyroHorns le pide a Claude Code (o Codex), con su conector de correo, solo los movimientos que faltan desde la última vez y actualiza el día, el mes y el año. La primera vez pide el año completo, de a un mes; después ya no vuelve a pedir lo anterior.</T>
      <T size={12} tone="muted">Actualizar al abrir con</T>
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        {(['claude', 'codex', 'off'] as const).map((id) => (
          <Chip key={id} label={NAMES[id]} soft={f.autoFetch !== id} onPress={() => f.set({ autoFetch: id, failures: 0 })} />
        ))}
      </View>
      <T size={12}>
        {covered ? `Al día hasta el ${windowText(f.coveredUntil, f.coveredUntil).replace(/^desde el .* hasta el /, '')}.` : 'Todavía no se pidió el año.'}
      </T>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <Pill small primary label={busy ? 'Trabajando…' : 'Actualizar ahora'} onPress={() => void run(false)} />
        <Pill small label="Pedir el año de nuevo" onPress={() => (busy ? undefined : Alert.alert('Pedir el año completo', 'Vuelve a leer desde el 1 de enero. Tarda y usa tu cupo de Claude; lo repetido no se duplica.', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Pedirlo', onPress: () => void run(true) }]))} />
        {busy ? (
          <>
            <ActivityIndicator />
            <Pill small label="Detener" onPress={cancelFetch} />
          </>
        ) : null}
      </View>
      {f.fetchLog.length ? (
        <View style={{ gap: 2 }}>
          <T size={12} tone="muted">Últimas peticiones</T>
          {f.fetchLog.slice(0, 8).map((e) => (
            <T key={`${e.at}-${e.from}`} size={12}>{logLine(e)}</T>
          ))}
        </View>
      ) : null}
      {f.autoFetch !== 'off' ? <T size={11} tone="muted">Necesita haber entrado a tu cuenta una vez en la terminal (Debian → «Claude»). Si no está, se apaga sola y te lo dice aquí.</T> : null}
    </View>
  );
}
