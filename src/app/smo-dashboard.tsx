// SMO Control Center — rediseño visual integral (D-SMO-5).

import { useCallback, useEffect, useState } from 'react';
import { FlatList, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle } from 'react-native-svg';
import { Glass } from '@/components/glass';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { PlasmaGradient } from '@/components/plasma';
import { AGENT_NAME } from '@/store/agent';
import { legibleOn } from '@/theme/contrast';
import { usePalette, useTheme } from '@/theme/use-palette';
import { COLOR_ERROR } from '@/theme/tokens';
import { healthCheck, type HealthReport, type HealthLevel } from '@/lib/smo/health';
import { usageAnalytics, type UsageSummary } from '@/lib/smo/analytics';
import { notificationManager, type SmoNotification } from '@/lib/smo/notifications';
import { costGuard, type Reservation } from '@/lib/smo/cost-guard';
import { degradedMode } from '@/lib/smo/degraded';
import { quotaManager } from '@/lib/smo/quota';
import { transferManager, type TransferPackage } from '@/lib/smo/transfer';
import { taskContinuity, type TaskCheckpoint } from '@/lib/smo/continuity';

// ── Constantes visuales ──────────────────────────────────────────────

const LEVEL_LABEL: Record<HealthLevel, string> = {
  0: 'Operativo',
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

const LEVEL_GLOW: Record<HealthLevel, string> = {
  0: 'rgba(34,197,94,0.35)',
  1: 'rgba(234,179,8,0.30)',
  2: 'rgba(249,115,22,0.30)',
  3: 'rgba(239,68,68,0.30)',
  4: 'rgba(153,27,27,0.25)',
};

const NOTIF_ICON: Record<string, string> = {
  failover: '🔄',
  recovery: '✅',
  budget_warning: '💰',
  budget_exceeded: '🚫',
  quota_warning: '📊',
  degraded_mode: '⚠️',
  auth_required: '🔑',
  auth_revoked: '🔒',
  provider_error: '❌',
  operation_settled: '✓',
};

// ── Componentes internos ─────────────────────────────────────────────

function StatusRing({ level, size = 56 }: { level: HealthLevel; size?: number }) {
  const pal = usePalette();
  const color = LEVEL_COLOR[level];
  const stroke = 4;
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const fill = level === 0 ? 1 : level === 1 ? 0.75 : level === 2 ? 0.5 : level === 3 ? 0.25 : 0.1;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ position: 'absolute', width: size * 0.36, height: size * 0.36, borderRadius: size, backgroundColor: color, boxShadow: `0 0 ${size * 0.4}px ${LEVEL_GLOW[level]}` }} />
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={pal.line} strokeWidth={stroke} />
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${length * fill} ${length}`} />
      </Svg>
    </View>
  );
}

function Stat({ label, value, unit, mono }: { label: string; value: string; unit?: string; mono?: boolean }) {
  const { text, muted } = usePalette();
  return (
    <View style={{ minWidth: 80, flex: 1, alignItems: 'center', paddingVertical: 8 }}>
      <T weight={mono ? 'mono' : 'bold'} size={20} style={{ color: text }} numberOfLines={1}>{value}</T>
      {unit ? <T size={11} weight="mono" style={{ color: muted, marginTop: 1 }}>{unit}</T> : null}
      <T size={11} style={{ color: muted, marginTop: 4, textTransform: 'uppercase', letterSpacing: 1 }} numberOfLines={1}>{label}</T>
    </View>
  );
}

function Divider() {
  const { line } = usePalette();
  return <View style={{ width: 1, height: 32, backgroundColor: line, alignSelf: 'center' }} />;
}

function SectionLabel({ children }: { children: string }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10, marginTop: 4 }}>
      <View style={{ width: 3, height: 14, borderRadius: 2, backgroundColor: theme.ember, marginRight: 8 }} />
      <T weight="semibold" size={12} style={{ textTransform: 'uppercase', letterSpacing: 1.2, opacity: 0.7 }}>{children}</T>
    </View>
  );
}

/** El estado del proveedor en palabras (antes salía en inglés: OK, DEGRADED, DOWN). */
const PROVIDER_STATUS: Record<string, string> = { ok: 'bien', degraded: 'con fallos', down: 'caído', unknown: 'sin datos' };

function ProviderDot({ name, status }: { name: string; status: string }) {
  const { text, muted } = usePalette();
  const color = status === 'ok' ? '#22C55E' : status === 'degraded' ? '#EAB308' : status === 'down' ? '#EF4444' : '#6B7280';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 5 }}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color, marginRight: 8, boxShadow: `0 0 6px ${color}` }} />
      <T size={13} style={{ color: text, flex: 1 }}>{name}</T>
      <T weight="mono" size={11} style={{ color: muted, textTransform: 'uppercase' }}>{PROVIDER_STATUS[status] ?? status}</T>
    </View>
  );
}

function BudgetBar({ spent, budget, color }: { spent: number; budget: number; color: string }) {
  const { line } = usePalette();
  const pct = budget > 0 ? Math.min(1, spent / budget) : 0;
  return (
    <View style={{ height: 6, borderRadius: 3, backgroundColor: line, marginTop: 8, overflow: 'hidden' }}>
      <LinearGradient
        colors={[color, pct > 0.7 ? COLOR_ERROR : color]}
        start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
        style={{ width: `${Math.max(2, pct * 100)}%` as any, height: '100%', borderRadius: 3 }}
      />
    </View>
  );
}

function EventRow({ n }: { n: SmoNotification }) {
  const { text, muted, line } = usePalette();
  const time = new Date(n.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const icon = NOTIF_ICON[n.type] ?? '📡';
  return (
    <View style={{ flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 1, borderColor: line }}>
      <T size={16} style={{ width: 28 }}>{icon}</T>
      <View style={{ flex: 1 }}>
        <T size={13} weight="medium" style={{ color: text }}>{n.title}</T>
        <T size={12} style={{ color: muted, marginTop: 2 }}>{n.message}</T>
      </View>
      <T weight="mono" size={10} style={{ color: muted, marginLeft: 8, marginTop: 2 }}>{time}</T>
    </View>
  );
}

// ── Pantalla principal ───────────────────────────────────────────────

export default function SmoDashboard() {
  const pal = usePalette();
  const theme = useTheme();
  const [report, setReport] = useState<HealthReport | null>(null);
  const [summary, setSummary] = useState<UsageSummary | null>(null);
  const [notifications, setNotifications] = useState<SmoNotification[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [transfers, setTransfers] = useState<TransferPackage[]>([]);
  const [checkpoints, setCheckpoints] = useState<TaskCheckpoint[]>([]);

  const refresh = useCallback(() => {
    setReport(healthCheck.report());
    setSummary(usageAnalytics.summary());
    setNotifications(notificationManager.recent(15));
    setReservations(costGuard.activeReservations());
    setTransfers([...transferManager.active(), ...transferManager.history().slice(0, 10)]);
    setCheckpoints([...taskContinuity.active(), ...taskContinuity.interrupted()]);
  }, []);

  useEffect(() => {
    refresh();
    const unsub1 = notificationManager.onNotification(() => refresh());
    const unsub2 = transferManager.onTransfer(() => refresh());
    const unsub3 = taskContinuity.onCheckpointChange(() => refresh());
    return () => { unsub1(); unsub2(); unsub3(); };
  }, [refresh]);

  const ga = costGuard.getGlobalAuth();
  const degraded = degradedMode.current();
  const level = degraded.level as HealthLevel;
  const activeRes = reservations.filter((r) => r.status === 'active');
  const pendingRes = reservations.filter((r) => r.status === 'pending_reconciliation');
  const totalReserved = reservations.reduce((s, r) => s + r.reservedUsd, 0);
  const providersOk = report?.providers.filter((p) => p.status === 'ok').length ?? 0;
  const providersTotal = report?.providers.length ?? 0;
  const totalTokens = summary ? summary.totalInputTokens + summary.totalOutputTokens : 0;
  const quotaAlerts = quotaManager.all()
    .map((q) => ({ id: q.providerId, pct: quotaManager.usagePercent(q.providerId), alert: quotaManager.alertLevel(q.providerId) }))
    .filter((q) => q.alert !== 'none');

  return (
    <Screen>
      <BackHeader title="Orquestador SMO" />
      <FlatList
        data={[1]}
        keyExtractor={() => 'smo'}
        contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
        renderItem={() => (
          <>
            {/* ─── A. Cabecera de estado ─── */}
            <Glass style={{ padding: 20, marginBottom: 12, borderRadius: 22 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <StatusRing level={level} />
                <View style={{ flex: 1, marginLeft: 16 }}>
                  <T weight="bold" size={18} style={{ color: pal.text }}>
                    Nivel {level}
                  </T>
                  <T weight="semibold" size={14} style={{ color: legibleOn(LEVEL_COLOR[level], pal.bg), marginTop: 2 }}>
                    {LEVEL_LABEL[level]}
                  </T>
                  {level > 0 && degraded.reason ? (
                    <T size={12} style={{ color: pal.muted, marginTop: 4 }}>{degraded.reason}</T>
                  ) : null}
                </View>
              </View>
              {report && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 14, justifyContent: 'space-evenly' }}>
                  <Stat label="Proveedores" value={`${providersOk}/${providersTotal}`} />
                  <Divider />
                  <Stat label="Locales" value={`${report.localServersRunning}`} />
                  <Divider />
                  <Stat label="Capacidades" value={`${Object.values(degraded.capabilities).filter(Boolean).length}`} />
                </View>
              )}
            </Glass>

            {/* ─── A2. Alertas de cuota ─── */}
            {quotaAlerts.length > 0 && (
              <Glass style={{ padding: 16, marginBottom: 12, borderRadius: 22 }}>
                <SectionLabel>Cuota</SectionLabel>
                {quotaAlerts.map((q) => {
                  const color = q.alert === 'exhausted' ? COLOR_ERROR : q.alert === 'critical' ? '#F97316' : '#EAB308';
                  return (
                    <View key={q.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 4 }}>
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color, marginRight: 8, boxShadow: `0 0 6px ${color}` }} />
                      <T size={13} style={{ color: pal.text, flex: 1 }}>{q.id}</T>
                      <T weight="mono" size={12} style={{ color: legibleOn(color, pal.bg) }}>
                        {q.pct !== null ? `${q.pct}%` : q.alert === 'exhausted' ? 'agotada' : q.alert === 'critical' ? 'crítica' : 'aviso'}
                      </T>
                    </View>
                  );
                })}
              </Glass>
            )}

            {/* ─── B. Autorización económica ─── */}
            {ga.enabled && (
              <Glass style={{ padding: 16, marginBottom: 12, borderRadius: 22 }}>
                <SectionLabel>Presupuesto</SectionLabel>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap' }}>
                  <T weight="mono" size={28} style={{ color: pal.text }}>
                    {ga.spentTodayUsd.toFixed(2)}
                  </T>
                  {ga.dailyBudgetUsd > 0 && (
                    <T weight="mono" size={14} style={{ color: pal.muted, marginLeft: 4 }}>
                      / {ga.dailyBudgetUsd.toFixed(2)} USD
                    </T>
                  )}
                  {ga.dailyBudgetUsd === 0 && (
                    <T size={12} style={{ color: pal.muted, marginLeft: 6 }}>USD hoy · sin límite</T>
                  )}
                </View>
                {ga.dailyBudgetUsd > 0 && (
                  <BudgetBar spent={ga.spentTodayUsd} budget={ga.dailyBudgetUsd} color={theme.ember} />
                )}
                {totalReserved > 0 && (
                  <T size={12} style={{ color: pal.muted, marginTop: 8 }}>
                    Reservado: {totalReserved.toFixed(4)} USD — {activeRes.length} activas, {pendingRes.length} pendientes
                  </T>
                )}
                {ga.revoked && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: COLOR_ERROR, marginRight: 6 }} />
                    <T weight="semibold" size={13} style={{ color: COLOR_ERROR }}>Autorización revocada</T>
                  </View>
                )}
              </Glass>
            )}

            {/* ─── C. Consumo ─── */}
            {summary && summary.totalRecords > 0 && (
              <Glass style={{ padding: 16, marginBottom: 12, borderRadius: 22 }}>
                <SectionLabel>Consumo</SectionLabel>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-evenly' }}>
                  <Stat label="Operaciones" value={`${summary.totalRecords}`} mono />
                  <Divider />
                  <Stat label="Tokens" value={totalTokens > 9999 ? `${(totalTokens / 1000).toFixed(1)}k` : `${totalTokens}`} mono />
                  <Divider />
                  <Stat label="Éxito" value={summary.totalRecords > 0 ? `${Math.round((summary.successCount / summary.totalRecords) * 100)}%` : '—'} mono />
                </View>
                {summary.totalEstimatedCostUsd > 0 && (
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 }}>
                    <T size={12} style={{ color: pal.muted }}>Costo confirmado</T>
                    <T weight="mono" size={12} style={{ color: pal.text }}>{summary.totalEstimatedCostUsd.toFixed(4)} USD</T>
                  </View>
                )}
                {summary.unknownCostCount > 0 && (
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
                    <T size={12} style={{ color: pal.muted }}>Sin costo conocido</T>
                    <T weight="mono" size={12} style={{ color: pal.muted }}>{summary.unknownCostCount}</T>
                  </View>
                )}
                {Object.keys(summary.byProvider).length > 0 && (
                  <View style={{ marginTop: 10, borderTopWidth: 1, borderColor: pal.line, paddingTop: 8 }}>
                    {Object.entries(summary.byProvider).map(([prov, data]) => (
                      <View key={prov} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
                        <T size={12} style={{ color: pal.muted }}>{prov}</T>
                        <T weight="mono" size={12} style={{ color: pal.text }}>
                          {data.records} ops{data.costUsd > 0 ? ` · ${data.costUsd.toFixed(4)}` : ''}
                        </T>
                      </View>
                    ))}
                  </View>
                )}
              </Glass>
            )}

            {/* ─── D. Reservas activas ─── */}
            {(activeRes.length > 0 || pendingRes.length > 0) && (
              <Glass style={{ padding: 16, marginBottom: 12, borderRadius: 22 }}>
                <SectionLabel>Reservas</SectionLabel>
                {activeRes.map((r) => (
                  <View key={r.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#22C55E', marginRight: 8 }} />
                      <T size={13} style={{ color: pal.text }}>{r.providerId}</T>
                    </View>
                    <T weight="mono" size={12} style={{ color: pal.muted }}>{r.reservedUsd.toFixed(4)} USD</T>
                  </View>
                ))}
                {pendingRes.map((r) => (
                  <View key={r.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#F97316', marginRight: 8 }} />
                      <T size={13} style={{ color: pal.text }}>{r.providerId}</T>
                    </View>
                    <T weight="mono" size={12} style={{ color: legibleOn('#F97316', pal.bg) }}>{r.reservedUsd.toFixed(4)} USD · pendiente</T>
                  </View>
                ))}
              </Glass>
            )}

            {/* ─── D2. Transferencias ─── */}
            {transfers.length > 0 && (
              <Glass style={{ padding: 16, marginBottom: 12, borderRadius: 22 }}>
                <SectionLabel>Transferencias</SectionLabel>
                {transfers.map((t) => {
                  const color = t.status === 'completed' ? '#22C55E'
                    : t.status === 'failed' || t.status === 'cancelled' ? COLOR_ERROR
                    : t.status === 'executing' ? '#3B82F6' : '#EAB308';
                  const label = t.status === 'completed' ? '✓' : t.status === 'failed' ? '✗'
                    : t.status === 'cancelled' ? '—' : t.status === 'executing' ? '⟳' : '…';
                  return (
                    <View key={t.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 4 }}>
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color, marginRight: 8, boxShadow: `0 0 6px ${color}` }} />
                      <T size={13} style={{ color: pal.text, flex: 1 }} numberOfLines={1}>
                        {AGENT_NAME[t.fromAgent] ?? t.fromAgent} → {t.toAgent ? (AGENT_NAME[t.toAgent] ?? t.toAgent) : '?'}
                      </T>
                      <T weight="mono" size={11} style={{ color: legibleOn(color, pal.bg) }}>{label}</T>
                    </View>
                  );
                })}
              </Glass>
            )}

            {/* ─── D3. Continuidad ─── */}
            {checkpoints.length > 0 && (
              <Glass style={{ padding: 16, marginBottom: 12, borderRadius: 22 }}>
                <SectionLabel>Continuidad</SectionLabel>
                {checkpoints.map((cp) => {
                  const running = cp.status === 'running';
                  const color = running ? '#3B82F6' : cp.status === 'interrupted' ? '#F97316' : '#EAB308';
                  return (
                    <View key={cp.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 4 }}>
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color, marginRight: 8, boxShadow: `0 0 6px ${color}` }} />
                      <View style={{ flex: 1 }}>
                        <T size={13} style={{ color: pal.text }} numberOfLines={1}>
                          {AGENT_NAME[cp.agent] ?? cp.agent}{cp.provider ? ` · ${cp.provider}` : ''}
                        </T>
                        {cp.lastMessage && (
                          <T size={11} style={{ color: pal.muted }} numberOfLines={1}>{cp.lastMessage}</T>
                        )}
                      </View>
                      <T weight="mono" size={11} style={{ color: legibleOn(color, pal.bg) }}>
                        {running ? '⟳' : cp.status === 'interrupted' ? '⏸' : '?'}
                      </T>
                    </View>
                  );
                })}
                {checkpoints.some((cp) => cp.status === 'interrupted' || cp.status === 'unknown') && (
                  <T size={11} style={{ color: pal.muted, marginTop: 6 }}>
                    Tareas interrumpidas: retomables desde el agente original o por transferencia.
                  </T>
                )}
              </Glass>
            )}

            {/* ─── E. Proveedores ─── */}
            {report && report.providers.length > 0 && (
              <Glass style={{ padding: 16, marginBottom: 12, borderRadius: 22 }}>
                <SectionLabel>Proveedores</SectionLabel>
                {report.providers.slice(0, 15).map((p) => (
                  <ProviderDot key={p.id} name={p.name} status={p.status} />
                ))}
                {report.providers.length > 15 && (
                  <T size={12} style={{ color: pal.muted, marginTop: 4 }}>y {report.providers.length - 15} más…</T>
                )}
              </Glass>
            )}

            {/* ─── F. Eventos recientes ─── */}
            {notifications.length > 0 && (
              <Glass style={{ padding: 16, marginBottom: 12, borderRadius: 22 }}>
                <SectionLabel>Eventos recientes</SectionLabel>
                {notifications.map((n, i) => <EventRow key={`${n.timestamp}-${i}`} n={n} />)}
              </Glass>
            )}

            {/* ─── G. Estado vacío ─── */}
            {!summary?.totalRecords && !ga.enabled && notifications.length === 0 && (
              <Glass style={{ padding: 24, borderRadius: 22, alignItems: 'center' }}>
                <PlasmaGradient style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
                  <T weight="bold" size={22} tone="onPlasma">◈</T>
                </PlasmaGradient>
                <T weight="semibold" size={15} style={{ color: pal.text, marginBottom: 4 }}>SMO inactivo</T>
                <T size={13} style={{ color: pal.muted, textAlign: 'center' }}>
                  Los datos aparecerán cuando se utilicen proveedores en la nube.
                </T>
              </Glass>
            )}
          </>
        )}
      />
    </Screen>
  );
}
