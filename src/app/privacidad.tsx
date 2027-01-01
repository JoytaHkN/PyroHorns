import { appsAudit, apkAudit } from '@pyrohorns/llama';
import { File } from 'expo-file-system';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Glass } from '@/components/glass';
import { Group, Item } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { apkFindings, rateApps, type ApkInfo, type AppInfo, type Finding, type Rated } from '@/lib/app-audit';
import { pickDocuments } from '@/lib/pick';
import { uid, useChat } from '@/store/chat';
import { usePalette } from '@/theme/use-palette';
import { Alert } from '@/components/dialog';
import { Spinner } from '@/components/spinner';

const LEVEL: Record<Finding['level'], string> = { alto: '🔴', medio: '🟠', info: 'ℹ️' };

function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  const pal = usePalette();
  return (
    <Pressable hitSlop={8} onPress={onPress} accessibilityRole="button" style={{ borderRadius: 999, borderWidth: 1, borderColor: on ? pal.ink : pal.line, backgroundColor: on ? pal.surface2 : 'transparent', paddingHorizontal: 12, paddingVertical: 7 }}>
      <T size={13} weight={on ? 'semibold' : 'regular'}>{label}</T>
    </Pressable>
  );
}

/** Auditoría de privacidad en el teléfono: qué ve cada app y qué dice por dentro un APK. Todo se calcula aquí; nada sale del teléfono. */
export default function Privacidad() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<'apps' | 'apk'>(params.tab === 'apk' ? 'apk' : 'apps');
  const [apps, setApps] = useState<Rated[] | null>(null);
  const [onlyRisky, setOnlyRisky] = useState(true);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<{ info: ApkInfo; findings: Finding[] } | null>(null);

  useEffect(() => {
    if (tab !== 'apps' || apps) return;
    setBusy(true);
    appsAudit()
      .then((list) => setApps(rateApps(list as AppInfo[])))
      .catch((e: unknown) => Alert.alert('No se pudo leer', e instanceof Error ? e.message : 'Inténtalo otra vez.'))
      .finally(() => setBusy(false));
  }, [tab, apps]);

  const pickApk = async () => {
    setBusy(true);
    try {
      const [picked] = await pickDocuments({ types: ['application/vnd.android.package-archive', '*/*'] });
      if (!picked) return;
      if (!/\.apk$/i.test(picked.name)) throw new Error('Elige un archivo .apk.');
      const info = (await apkAudit(decodeURI(picked.uri.replace(/^file:\/\//, '')))) as ApkInfo;
      setReport({ info, findings: apkFindings(info) });
      new File(picked.uri).delete();
    } catch (e) {
      Alert.alert('No se pudo revisar', e instanceof Error ? e.message : 'Inténtalo otra vez.');
    } finally {
      setBusy(false);
    }
  };
  const saveNote = () => {
    if (!report) return;
    const text = [`${report.info.label} (${report.info.package}) ${report.info.version}`, ...report.findings.map((f) => `- [${f.level}] ${f.text}`), '', '#auditoria'].join('\n');
    useChat.getState().saveItem({ id: uid(), kind: 'note', title: `Revisión de APK: ${report.info.label}`, text, createdAt: Date.now(), updatedAt: Date.now() });
    Alert.alert('Guardado', 'Está en Notas, con la etiqueta #auditoria.');
  };

  const shown = (apps ?? []).filter((r) => !onlyRisky || r.score >= 3).slice(0, 80);
  return (
    <Screen>
      <BackHeader title="Privacidad de apps" subtitle="Qué ven tus apps" />
      <View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingBottom: 6 }}>
        <Chip label="Apps del teléfono" on={tab === 'apps'} onPress={() => setTab('apps')} />
        <Chip label="Revisar un APK" on={tab === 'apk'} onPress={() => setTab('apk')} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 12, gap: 8 }}>
        {busy ? <Spinner /> : null}
        {tab === 'apps' ? (
          <>
            <T size={12} tone="muted">
              Solo apps con icono de inicio. Los permisos que se muestran son los concedidos ahora; puedes quitarlos en Ajustes del teléfono → Apps → Permisos. La nota (0 a 10) suma cuántos datos delicados ve cada app: no dice que sea mala.
            </T>
            <Chip label={onlyRisky ? 'Mostrando las más delicadas · ver todas' : 'Mostrando todas · solo las delicadas'} onPress={() => setOnlyRisky((v) => !v)} />
            <Group>
              {shown.map((r, i) => (
                <Item
                  key={r.app.package}
                  first={i === 0}
                  icon="lock"
                  title={`${r.app.label}  ·  ${r.score}/10`}
                  subtitle={r.data.length ? `${r.data.join(', ')}${r.hasInternet ? ' · con internet' : ''}` : 'Sin datos delicados concedidos'}
                />
              ))}
            </Group>
            {apps && !shown.length ? <T size={13} tone="muted">Ninguna app tiene muchos datos delicados concedidos.</T> : null}
          </>
        ) : (
          <>
            <T size={12} tone="muted">Elige un archivo .apk (por ejemplo uno que vas a instalar). Se lee su manifiesto sin instalarlo ni ejecutarlo. Es una revisión básica de configuración, no un análisis de virus.</T>
            <Chip label="Elegir un APK" on onPress={() => void pickApk()} />
            {report ? (
              <Glass raised style={{ borderRadius: 20, padding: 14, gap: 8 }}>
                <T weight="semibold">{`${report.info.label} · ${report.info.version}`}</T>
                <T size={12} tone="muted">{`${report.info.package} · apunta a Android ${report.info.targetSdk} · ${report.info.permissions.length} permisos · ${report.info.components.length} componentes`}</T>
                {report.findings.map((f, i) => (
                  <T key={i} size={13}>{`${LEVEL[f.level]} ${f.text}`}</T>
                ))}
                <Chip label="Guardar como nota" onPress={saveNote} />
              </Glass>
            ) : null}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
