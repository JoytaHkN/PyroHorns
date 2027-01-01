/**
 * P071: «⚖️ Reparto de modelos». Muestra, para cada actividad (Taller, chat, ver fotos, documentos largos, tareas rápidas), qué modelo
 * de tu plan OpenCode Go se usa y su respaldo gratis; se puede cambiar el criterio (equilibrado, capaz, barato, manual) y, en «manual»,
 * elegir el modelo de cada actividad con la rueda. La lógica pura está en `lib/smo/reparto.ts`.
 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { BackHeader, Screen } from '@/components/screen';
import { Group, Item, SectionLabel } from '@/components/list';
import { ModelWheelPicker } from '@/components/model-wheel';
import { Chip, Pill } from '@/components/premium';
import { T } from '@/components/text';
import { UsoOpenCodeGo } from '@/components/uso-opencode-go';
import { avisoPresupuesto, etiquetaModoPresupuesto, modoPresupuestoAhora, usoRecordado } from '@/lib/opencode-uso';
import { ACTIVIDADES, bolsaDeModelo, esPago, etiquetaBolsa, repartir, type CriterioReparto } from '@/lib/smo/reparto';
import { describirModelo } from '@/lib/model-purpose';
import { useLocalAgents } from '@/store/local-agents';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';

const CRITERIOS: { id: CriterioReparto; label: string; hint: string }[] = [
  { id: 'equilibrado', label: 'Automático', hint: 'Capaz pero cuidando el costo' },
  { id: 'capaz', label: 'El más capaz', hint: 'La mejor calidad, más caro' },
  { id: 'barato', label: 'El más barato', hint: 'Lo que menos gasta' },
  { id: 'manual', label: 'Manual', hint: 'Eliges tú cada actividad' },
];

const precio = (m?: { costIn?: number; costOut?: number } | null) =>
  m ? (m.costIn || m.costOut ? `$${m.costIn ?? 0}/$${m.costOut ?? 0}` : 'gratis') : '';

export default function RepartoModelos() {
  const pal = usePalette();
  const models = useLocalAgents((x) => x.openCode);
  const s = useSettings();
  const criterio = s.repartoCriterio;
  const pagoCount = models.filter(esPago).length;
  const modo = modoPresupuestoAhora();
  const aviso = avisoPresupuesto(usoRecordado()?.uso ?? null);
  const asignaciones = useMemo(() => (criterio === 'manual' ? [] : repartir(models, criterio, modo)), [models, criterio, modo]);
  const [editando, setEditando] = useState<string | null>(null);

  const opcionesRueda = useMemo(
    () => models.map((m) => ({ id: m.id, label: m.name, description: describirModelo(m, 'opencode'), hint: `${m.technical}${esPago(m) ? ` · ${precio(m)} · ${etiquetaBolsa[bolsaDeModelo(m)]}` : ' · gratis'}` })),
    [models],
  );

  return (
    <Screen>
      <BackHeader title="⚖️ Reparto de modelos" subtitle={pagoCount ? `${pagoCount} modelos de tu plan OpenCode Go` : 'Conecta tu llave de OpenCode en Inicio de sesión'} />
      <ScrollView contentContainerStyle={{ gap: 10, padding: 12, paddingBottom: 32 }}>
        <UsoOpenCodeGo />
        {aviso ? (
          <View style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 14, padding: 10, gap: 4 }}>
            <T size={12} weight="semibold">{`Presupuesto Go: ${etiquetaModoPresupuesto[modo]}`}</T>
            <T size={11} tone="muted">{aviso}</T>
          </View>
        ) : null}
        {!models.length ? (
          <Group>
            <Item first icon="spark" title="Aún no hay modelos de OpenCode" subtitle="Ábrelo en el selector de agente y toca «↻ Actualizar»; con tu llave salen los de tu plan de pago." onPress={() => router.back()} />
          </Group>
        ) : null}

        <T size={12} tone="muted">Cada actividad usa el mejor modelo de tu plan de pago; sin saldo o en «El más barato», baja al gratis equivalente. Con presupuesto apretado, el automático evita modelos pesados (puedes elegir uno pesado a mano).</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {CRITERIOS.map((c) => (
            <Chip key={c.id} label={c.label} soft={criterio !== c.id} onPress={() => s.setRepartoCriterio(c.id)} />
          ))}
        </View>
        <T size={11} tone="muted">{CRITERIOS.find((c) => c.id === criterio)!.hint}</T>

        {criterio === 'manual' ? (
          <>
            <SectionLabel>Elige el modelo de cada actividad</SectionLabel>
            {ACTIVIDADES.map((a) => {
              const elegido = s.repartoManual[a.id];
              const m = models.find((x) => x.id === elegido);
              return (
                <View key={a.id} style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 16, padding: 12, gap: 8 }}>
                  <Pressable onPress={() => setEditando(editando === a.id ? null : a.id)} accessibilityRole="button">
                    <T weight="semibold">{`${a.emoji} ${a.label}`}</T>
                    <T size={12} tone="muted">{m ? `${m.name} · ${precio(m)}` : 'Sin elegir (se usa el equilibrado)'}</T>
                    {m ? <T size={11} tone="muted">{describirModelo(m, 'opencode')}</T> : null}
                  </Pressable>
                  {editando === a.id ? (
                    <View style={{ gap: 6 }}>
                      <ModelWheelPicker title={a.label} options={opcionesRueda} value={elegido ?? null} onChange={(id) => s.setRepartoManual(a.id, id)} visibleItems={3} />
                      {elegido ? <Pill small label="Quitar (usar el equilibrado)" onPress={() => s.setRepartoManual(a.id, null)} /> : null}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </>
        ) : (
          <>
            <SectionLabel>Qué modelo usa cada actividad</SectionLabel>
            {asignaciones.map(({ actividad, pago, gratis }) => {
              const principal = criterio === 'barato' ? gratis ?? pago : pago ?? gratis;
              const respaldo = criterio === 'barato' ? null : gratis;
              return (
                <View key={actividad.id} style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 16, padding: 12, gap: 3 }}>
                  <T weight="semibold">{`${actividad.emoji} ${actividad.label}`}</T>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <T weight="semibold" tone="ink">{principal?.name ?? '—'}</T>
                    {principal ? <T size={11} tone="muted">{esPago(principal) ? `Go · ${precio(principal)} · ${etiquetaBolsa[bolsaDeModelo(principal)]}` : 'gratis'}</T> : null}
                  </View>
                  <T size={11} tone="muted">{actividad.para}</T>
                  {principal ? <T size={11} tone="muted">{describirModelo(principal, 'opencode')}</T> : null}
                  {respaldo && respaldo.id !== principal?.id ? (
                    <>
                      <T size={11} tone="muted">{`Respaldo gratis: ${respaldo.name}`}</T>
                      <T size={11} tone="muted">{describirModelo(respaldo, 'opencode')}</T>
                    </>
                  ) : null}
                </View>
              );
            })}
          </>
        )}

        <T size={11} tone="muted" style={{ marginTop: 6 }}>El Taller elige el modelo según la fase del Método (Plan → arquitectura, Hacer → desarrollo). Un modelo fijado a mano en el chat o el Taller manda sobre esto.</T>
      </ScrollView>
    </Screen>
  );
}
