import { useCallback, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { Switch } from 'heroui-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { usePalette } from '@/theme/use-palette';
import { AGENT_NAME, type WorkshopAgent } from '@/store/agent';
import { usePermisosAgente, type RegistroPermiso } from '@/store/permisos-agente';
import {
  HERRAMIENTAS_TALLER,
  NIVELES_INFO,
  PERMISOS_DEFAULT,
  type NivelHerramienta,
  type PermisosAgente,
} from '@/lib/permisos-agente';
import type { Access } from '@/lib/workshop';

const AGENTES: WorkshopAgent[] = ['claude', 'codex', 'opencode', 'agy', 'dsh', 'cloud', 'local'];
const ACCESS_LABELS: Record<Access, string> = { plan: 'Solo plan', ask: 'Preguntar', edits: 'Aceptar ediciones', full: 'Acceso total' };
const ACCESS_ORDER: Access[] = ['plan', 'ask', 'edits', 'full'];
const NIVELES: NivelHerramienta[] = ['lectura', 'modificacion', 'ejecucion', 'sensible', 'externa'];
const NIVELES_SIN_HERRAMIENTAS: Set<NivelHerramienta> = new Set(['sensible', 'externa']);

export default function PermisosAgenteScreen() {
  const pal = usePalette();
  const { permisosDe, setPermisos, resetPermisos, resetTodos, registro } = usePermisosAgente();
  const [seleccionado, setSeleccionado] = useState<WorkshopAgent | null>(null);
  const [verRegistro, setVerRegistro] = useState(false);

  const permisos = seleccionado ? permisosDe(seleccionado) : null;

  const toggleNivel = useCallback(
    (nivel: NivelHerramienta) => {
      if (!seleccionado || !permisos) return;
      setPermisos(seleccionado, { [nivel]: !permisos[nivel] });
    },
    [seleccionado, permisos, setPermisos],
  );

  const cambiarAcceso = useCallback(
    (dir: 1 | -1) => {
      if (!seleccionado || !permisos) return;
      const idx = ACCESS_ORDER.indexOf(permisos.accesoMaximo);
      const next = ACCESS_ORDER[idx + dir];
      if (next) setPermisos(seleccionado, { accesoMaximo: next });
    },
    [seleccionado, permisos, setPermisos],
  );

  const handleReset = useCallback(() => {
    if (!seleccionado) return;
    Alert.alert('Restaurar permisos', `¿Restaurar los permisos de ${AGENT_NAME[seleccionado]} a los valores por defecto?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Restaurar', onPress: () => resetPermisos(seleccionado) },
    ]);
  }, [seleccionado, resetPermisos]);

  const handleResetTodos = useCallback(() => {
    Alert.alert('Restaurar todos', '¿Restaurar los permisos de todos los agentes?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Restaurar', onPress: resetTodos },
    ]);
  }, [resetTodos]);

  const esDefault = (p: PermisosAgente) =>
    NIVELES.every((n) => p[n] === PERMISOS_DEFAULT[n]) &&
    p.accesoMaximo === PERMISOS_DEFAULT.accesoMaximo &&
    p.bloqueadas.length === 0;

  const renderAgente = ({ item }: { item: WorkshopAgent }) => {
    const p = permisosDe(item);
    const activo = seleccionado === item;
    const personalizado = !esDefault(p);
    return (
      <Pressable
        onPress={() => setSeleccionado(activo ? null : item)}
        style={{
          backgroundColor: activo ? pal.ink + '22' : pal.surface,
          borderRadius: 12,
          padding: 14,
          marginBottom: 8,
          borderWidth: activo ? 1 : 0,
          borderColor: pal.ink,
        }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <T style={{ fontWeight: '600', fontSize: 15 }}>{AGENT_NAME[item]}</T>
          {personalizado && <T tone="muted" style={{ fontSize: 12 }}>Personalizado</T>}
        </View>
        <T tone="muted" style={{ fontSize: 12, marginTop: 2 }}>
          {ACCESS_LABELS[p.accesoMaximo]} · {NIVELES.filter((n) => p[n]).length}/{NIVELES.length} niveles
        </T>
      </Pressable>
    );
  };

  return (
    <Screen>
      <BackHeader title="Permisos por agente" />
      <FlatList
        data={AGENTES}
        keyExtractor={(a) => a}
        renderItem={renderAgente}
        contentContainerStyle={{ padding: 16 }}
        ListHeaderComponent={
          <View style={{ marginBottom: 12 }}>
            <T tone="muted" style={{ fontSize: 13, marginBottom: 8 }}>
              Configura qué puede hacer cada agente del Taller. Los cambios se aplican en la próxima ejecución.
            </T>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable onPress={() => setVerRegistro(!verRegistro)}>
                <T style={{ color: pal.ink, fontSize: 13 }}>{verRegistro ? 'Ocultar registro' : 'Ver registro'}</T>
              </Pressable>
              <Pressable onPress={handleResetTodos}>
                <T style={{ color: pal.ink, fontSize: 13 }}>Restaurar todos</T>
              </Pressable>
            </View>
          </View>
        }
        ListFooterComponent={
          <>
            {seleccionado && permisos && (
              <Glass style={{ padding: 16, marginTop: 8 }}>
                <T style={{ fontWeight: '700', fontSize: 15, marginBottom: 12 }}>{AGENT_NAME[seleccionado]}</T>

                <T tone="muted" style={{ fontSize: 13, marginBottom: 8 }}>Acceso máximo</T>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 }}>
                  <Pressable onPress={() => cambiarAcceso(-1)} disabled={permisos.accesoMaximo === 'plan'}>
                    <T style={{ fontSize: 20, opacity: permisos.accesoMaximo === 'plan' ? 0.3 : 1 }}>◀</T>
                  </Pressable>
                  <T style={{ fontWeight: '600', flex: 1, textAlign: 'center' }}>{ACCESS_LABELS[permisos.accesoMaximo]}</T>
                  <Pressable onPress={() => cambiarAcceso(1)} disabled={permisos.accesoMaximo === 'full'}>
                    <T style={{ fontSize: 20, opacity: permisos.accesoMaximo === 'full' ? 0.3 : 1 }}>▶</T>
                  </Pressable>
                </View>

                <T tone="muted" style={{ fontSize: 13, marginBottom: 8 }}>Niveles de herramientas</T>
                {NIVELES.map((n) => {
                  const sinHerramientas = NIVELES_SIN_HERRAMIENTAS.has(n);
                  return (
                    <View key={n} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, opacity: sinHerramientas ? 0.5 : 1 }}>
                      <View style={{ flex: 1 }}>
                        <T style={{ fontSize: 14 }}>{NIVELES_INFO[n].label}</T>
                        <T tone="muted" style={{ fontSize: 12 }}>
                          {NIVELES_INFO[n].descripcion}{sinHerramientas ? ' (sin herramientas aún)' : ''}
                        </T>
                      </View>
                      <Switch isSelected={permisos[n]} onSelectedChange={() => toggleNivel(n)} />
                    </View>
                  );
                })}

                <T tone="muted" style={{ fontSize: 13, marginTop: 16, marginBottom: 4 }}>Herramientas del Taller</T>
                {HERRAMIENTAS_TALLER.map((h) => {
                  const bloqueada = permisos.bloqueadas.includes(h.nombre);
                  const nivelOff = !permisos[h.nivel];
                  return (
                    <View key={h.nombre} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6 }}>
                      <View style={{ flex: 1 }}>
                        <T style={{ fontSize: 13, opacity: nivelOff ? 0.5 : 1 }}>{h.nombre}</T>
                        <T tone="muted" style={{ fontSize: 11 }}>{h.descripcion} · {NIVELES_INFO[h.nivel].label}</T>
                      </View>
                      <Switch
                        isSelected={!bloqueada && !nivelOff}
                        onSelectedChange={() => {
                          const newBloqueadas = bloqueada
                            ? permisos.bloqueadas.filter((b) => b !== h.nombre)
                            : [...permisos.bloqueadas, h.nombre];
                          setPermisos(seleccionado, { bloqueadas: newBloqueadas });
                        }}
                        isDisabled={nivelOff}
                                             />
                    </View>
                  );
                })}

                <Pressable onPress={handleReset} style={{ marginTop: 16, alignSelf: 'center' }}>
                  <T style={{ color: pal.ink, fontSize: 13 }}>Restaurar por defecto</T>
                </Pressable>
              </Glass>
            )}

            {verRegistro && (
              <Glass style={{ padding: 16, marginTop: 12 }}>
                <T style={{ fontWeight: '700', fontSize: 15, marginBottom: 8 }}>Registro de permisos</T>
                {registro.length === 0 ? (
                  <T tone="muted" style={{ fontSize: 13 }}>Sin registros aún</T>
                ) : (
                  registro.slice(0, 20).map((r: RegistroPermiso) => (
                    <View key={r.id} style={{ paddingVertical: 4, borderBottomWidth: 0.5, borderBottomColor: pal.line }}>
                      <T style={{ fontSize: 12 }}>
                        {AGENT_NAME[r.agente]} → {r.herramienta}: {r.resultado}
                      </T>
                      <T tone="muted" style={{ fontSize: 11 }}>{r.motivo} · {new Date(r.fecha).toLocaleTimeString()}</T>
                    </View>
                  ))
                )}
              </Glass>
            )}
          </>
        }
      />
    </Screen>
  );
}
