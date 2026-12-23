// SMO-6: Dashboard del Smart Model Orchestrator (D-SMO-5: pantalla propia).

import { useCallback, useEffect, useState } from 'react';
import { FlatList, View } from 'react-native';
import { Glass } from '@/components/glass';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { usePalette } from '@/theme/use-palette';
import { healthCheck, type HealthReport, type HealthLevel } from '@/lib/smo/health';
import { usageAnalytics, type UsageSummary } from '@/lib/smo/analytics';
import { notificationManager, type SmoNotification } from '@/lib/smo/notifications';
import { costGuard, type Reservation } from '@/lib/smo/cost-guard';
import { degradedMode } from '@/lib/smo/degraded';

const LEVEL_LABEL: Record<HealthLevel, string> = {
  0: 'Normal',
  1: 'Proveedor caído',
  2: 'Solo gratuitos',
  3: 'Solo local',
  4: 'Solo lectura',
};

const LEVEL_COLOR: Record<HealthLevel, string> = {
  0: '#22C55E',
  1: '#EAB308',
  2: '#F97316',
  3: '#EF4444',
  4: '#991B1B',
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { muted } = usePalette();
  return (
    <View style={{ marginBottom: 16 }}>
      <T style={{ fontSize: 14, fontWeight: '600', color: muted, marginBottom: 8 }}>{title}</T>
      {children}
    </View>
  );
}

function ProviderRow({ name, status }: { id: string; name: string; status: string }) {
  const { text, muted } = usePalette();
  const dot = status === 'ok' ? '#22C55E' : status === 'degraded' ? '#EAB308' : status === 'down' ? '#EF4444' : '#6B7280';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 4 }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot, marginRight: 8 }} />
      <T style={{ color: text, flex: 1 }}>{name}</T>
      <T style={{ color: muted, fontSize: 12 }}>{status}</T>
    </View>
  );
}

function NotificationRow({ n }: { n: SmoNotification }) {
  const { text, muted } = usePalette();
  const time = new Date(n.timestamp).toLocaleTimeString();
  return (
    <View style={{ paddingVertical: 4 }}>
      <T style={{ color: text, fontSize: 13 }}>{n.title}</T>
      <T style={{ color: muted, fontSize: 12 }}>{n.message} — {time}</T>
    </View>
  );
}

export default function SmoDashboard() {
  const { text, muted } = usePalette();
  const [report, setReport] = useState<HealthReport | null>(null);
  const [summary, setSummary] = useState<UsageSummary | null>(null);
  const [notifications, setNotifications] = useState<SmoNotification[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);

  const refresh = useCallback(() => {
    setReport(healthCheck.report());
    setSummary(usageAnalytics.summary());
    setNotifications(notificationManager.recent(15));
    setReservations(costGuard.activeReservations());
  }, []);

  useEffect(() => {
    refresh();
    const unsub = notificationManager.onNotification(() => refresh());
    return unsub;
  }, [refresh]);

  const ga = costGuard.getGlobalAuth();
  const degraded = degradedMode.current();
  const level = degraded.level;
  const activeRes = reservations.filter((r) => r.status === 'active');
  const pendingRes = reservations.filter((r) => r.status === 'pending_reconciliation');
  const totalReserved = reservations.reduce((s, r) => s + r.reservedUsd, 0);

  return (
    <Screen>
      <BackHeader title="SMO Dashboard" />
      <FlatList
        data={[1]}
        keyExtractor={() => 'content'}
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        renderItem={() => (
          <>
            <Glass style={{ padding: 16, marginBottom: 16, borderRadius: 12 }}>
              <T style={{ fontSize: 18, fontWeight: '700', color: text, marginBottom: 4 }}>Estado del sistema</T>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: LEVEL_COLOR[level], marginRight: 8 }} />
                <T style={{ color: text, fontSize: 16 }}>Nivel {level}: {LEVEL_LABEL[level]}</T>
              </View>
              {report && (
                <T style={{ color: muted, fontSize: 12 }}>
                  {report.providers.filter((p) => p.status === 'ok').length} proveedores OK · {report.localServersRunning} servidores locales
                </T>
              )}
              {level > 0 && <T style={{ color: muted, fontSize: 12, marginTop: 4 }}>{degraded.reason}</T>}
            </Glass>

            {ga.enabled && (
              <Glass style={{ padding: 16, marginBottom: 16, borderRadius: 12 }}>
                <Section title="Autorización económica">
                  <T style={{ color: text }}>
                    {ga.dailyBudgetUsd > 0
                      ? `${ga.spentTodayUsd.toFixed(2)} / ${ga.dailyBudgetUsd.toFixed(2)} USD consumidos hoy`
                      : `${ga.spentTodayUsd.toFixed(2)} USD consumidos hoy (sin límite diario)`}
                  </T>
                  {totalReserved > 0 && (
                    <T style={{ color: muted, fontSize: 12, marginTop: 4 }}>
                      Reservado: {totalReserved.toFixed(4)} USD ({activeRes.length} activas, {pendingRes.length} pendientes)
                    </T>
                  )}
                  {ga.revoked && <T style={{ color: '#EF4444', marginTop: 4 }}>Autorización revocada</T>}
                </Section>
              </Glass>
            )}

            {summary && summary.totalRecords > 0 && (
              <Glass style={{ padding: 16, marginBottom: 16, borderRadius: 12 }}>
                <Section title="Consumo">
                  <T style={{ color: text }}>
                    {summary.totalRecords} operaciones · {summary.totalInputTokens + summary.totalOutputTokens} tokens
                  </T>
                  <T style={{ color: muted, fontSize: 12 }}>
                    {summary.successCount} exitosas · {summary.errorCount} con error
                  </T>
                  {summary.totalEstimatedCostUsd > 0 && (
                    <T style={{ color: muted, fontSize: 12 }}>Costo confirmado: {summary.totalEstimatedCostUsd.toFixed(4)} USD</T>
                  )}
                  {summary.unknownCostCount > 0 && (
                    <T style={{ color: muted, fontSize: 12 }}>{summary.unknownCostCount} sin costo conocido</T>
                  )}
                  {Object.entries(summary.byProvider).map(([prov, data]) => (
                    <T key={prov} style={{ color: muted, fontSize: 12, marginLeft: 8 }}>
                      {prov}: {data.records} ops, {data.costUsd > 0 ? `${data.costUsd.toFixed(4)} USD` : 'sin costo conocido'}
                    </T>
                  ))}
                </Section>
              </Glass>
            )}

            {(activeRes.length > 0 || pendingRes.length > 0) && (
              <Glass style={{ padding: 16, marginBottom: 16, borderRadius: 12 }}>
                <Section title="Reservas">
                  {activeRes.map((r) => (
                    <T key={r.id} style={{ color: muted, fontSize: 12 }}>
                      {r.providerId}: {r.reservedUsd.toFixed(4)} USD · activa
                    </T>
                  ))}
                  {pendingRes.map((r) => (
                    <T key={r.id} style={{ color: '#F97316', fontSize: 12 }}>
                      {r.providerId}: {r.reservedUsd.toFixed(4)} USD · pendiente de conciliación
                    </T>
                  ))}
                </Section>
              </Glass>
            )}

            {report && report.providers.length > 0 && (
              <Glass style={{ padding: 16, marginBottom: 16, borderRadius: 12 }}>
                <Section title="Proveedores">
                  {report.providers.slice(0, 15).map((p) => (
                    <ProviderRow key={p.id} id={p.id} name={p.name} status={p.status} />
                  ))}
                  {report.providers.length > 15 && (
                    <T style={{ color: muted, fontSize: 12 }}>y {report.providers.length - 15} más…</T>
                  )}
                </Section>
              </Glass>
            )}

            {notifications.length > 0 && (
              <Glass style={{ padding: 16, borderRadius: 12 }}>
                <Section title="Eventos recientes">
                  {notifications.map((n, i) => <NotificationRow key={`${n.timestamp}-${i}`} n={n} />)}
                </Section>
              </Glass>
            )}

            {!summary?.totalRecords && !ga.enabled && notifications.length === 0 && (
              <Glass style={{ padding: 16, borderRadius: 12 }}>
                <T style={{ color: muted }}>Sin registros. Los datos aparecerán al usar proveedores en la nube.</T>
              </Glass>
            )}
          </>
        )}
      />
    </Screen>
  );
}
