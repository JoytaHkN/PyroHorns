import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { SectionLabel } from '@/components/list';
import { Pill } from '@/components/premium';
import { ProxmoxPanel } from '@/components/proxmox-panel';
import { AvanceGuia, PasoTarjeta, SubPaso, Comando } from '@/components/pasos';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import {
  EJERCICIOS_LAB,
  ENLACES_OFICIALES,
  ETAPAS_LAB,
  LAB_GUIA_ID,
  OBJETIVOS,
  PERFILES_RAM,
  RAM_OPCIONES,
  RED_LAB,
  calcularRam,
  comandoInstalarRegla,
  comandoPruebaEjercicio,
  comandoSesionesFtp,
  nodosDiagrama,
  subpasosDeEtapa,
  type ObjetivoId,
} from '@/lib/laboratorio-casa';
import type { VmProxmox } from '@/lib/proxmox';
import { useProxmoxAjustes } from '@/store/proxmox';
import { useGuias } from '@/store/guias';
import { useSettings } from '@/store/settings';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';

const OBJETIVOS_ORDEN: ObjetivoId[] = ['metasploitable', 'dvwa', 'juice'];

function copiar(texto: string, etiqueta?: string) {
  void Clipboard.setStringAsync(texto).then(() => Alert.notice('Copiado', etiqueta ?? 'Pégalo en la consola correspondiente.'));
}

export default function LaboratorioCasaScreen() {
  const pal = usePalette();
  const redAccepted = useSettings((s) => s.redAccepted);
  const acceptRed = useSettings((s) => s.acceptRed);
  const avisoS13 = useRef(false);

  const ramGb = useProxmoxAjustes((s) => s.ramGb);
  const perfilRam = useProxmoxAjustes((s) => s.perfilRam);
  const objetivo = useProxmoxAjustes((s) => s.objetivo);
  const ejerciciosHechos = useProxmoxAjustes((s) => s.ejerciciosHechos);

  // El paso que toca según los marcados como hechos (1..6).
  const hechos = useGuias((s) => s.hechos[LAB_GUIA_ID]) ?? [];
  const primerPendiente = ETAPAS_LAB.find((e) => !hechos.includes(e.n))?.n ?? 6;

  const [etapaSel, setEtapaSel] = useState<number>(primerPendiente);
  const [nodoSel, setNodoSel] = useState<string | null>(null);
  const [ejSel, setEjSel] = useState<number>(2);
  const [vmsLive, setVmsLive] = useState<VmProxmox[]>([]);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [yEjercicios, setYEjercicios] = useState(0);

  // S13: misma aceptación de uso responsable que Red Cyber (solo la primera vez).
  useEffect(() => {
    if (!redAccepted && !avisoS13.current) {
      avisoS13.current = true;
      Alert.alert(
        'Red Cyber: uso responsable',
        'Es para pruebas autorizadas: sistemas propios, con permiso del dueño o retos CTF. Úsalo solo así.',
        [
          { text: 'Cancelar', style: 'cancel', onPress: () => router.back() },
          { text: 'Acepto', onPress: () => acceptRed() },
        ],
        { cancelable: false },
      );
    }
  }, [redAccepted, acceptRed]);

  const onVms = useCallback((vms: VmProxmox[]) => setVmsLive(vms), []);

  const nodos = nodosDiagrama(objetivo);
  const ram = calcularRam(ramGb, perfilRam, objetivo);
  const etapaActual = ETAPAS_LAB.find((e) => e.n === etapaSel) ?? ETAPAS_LAB[0]!;
  const subpasos = subpasosDeEtapa(etapaSel, objetivo);
  const ejercicio = EJERCICIOS_LAB.find((e) => e.id === ejSel) ?? EJERCICIOS_LAB[0]!;
  const idRegla = 100099 + ejercicio.id;

  const estadoDeNodo = (id: string): boolean | null => {
    if (!vmsLive.length) return null;
    const baj = vmsLive.map((v) => ({ ...v, n: v.nombre.toLowerCase() }));
    const m = baj.find((v) => (id === 'kali' ? v.n.includes('kali') : id === 'wazuh' ? v.n.includes('wazuh') : v.n.includes('meta') || v.n.includes('dvwa') || v.n.includes('juice')));
    return m ? m.encendida : null;
  };

  const abrirEnlace = (url: string) => {
    void Linking.openURL(url).catch(() => Alert.alert('No se pudo abrir el enlace', url));
  };

  return (
    <Screen keyboard>
      <BackHeader title="🧪 Laboratorio en casa" subtitle="Un PC viejo, software libre y una red cerrada donde practicar sin dañar nada real." />
      <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 44 }} keyboardShouldPersistTaps="handled">
        {/* Estado general + selector de las 6 etapas */}
        <Glass raised style={{ borderRadius: 24, padding: 14, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <T size={15} weight="semibold">Tu laboratorio</T>
            <T size={12} tone="muted">
              {vmsLive.length ? `· ● ${vmsLive.filter((v) => v.encendida).length} de ${vmsLive.length} encendidas` : '· guía paso a paso'}
            </T>
            <View style={{ borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: pal.surface2, borderWidth: 1, borderColor: pal.line }}>
              <T size={10} weight="semibold">vmbr1 sin salida ✓</T>
            </View>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {ETAPAS_LAB.map((e) => {
              const hecho = hechos.includes(e.n);
              const activo = etapaSel === e.n;
              return (
                <Pressable
                  key={e.n}
                  onPress={() => setEtapaSel(e.n)}
                  accessibilityRole="button"
                  accessibilityLabel={`Etapa ${e.n}: ${e.corto}${hecho ? ', hecha' : ''}`}
                  accessibilityState={{ selected: activo }}
                  style={({ pressed }) => ({
                    borderRadius: 999,
                    paddingHorizontal: 11,
                    paddingVertical: 7,
                    borderWidth: 1,
                    borderColor: activo ? pal.ink : pal.line,
                    backgroundColor: activo ? pal.ink : pal.surface2,
                    opacity: pressed ? 0.75 : 1,
                  })}
                >
                  <T size={12} weight="semibold" style={activo ? { color: pal.bg } : undefined}>
                    {hecho && !activo ? `✓ ` : ''}{e.corto}
                  </T>
                </Pressable>
              );
            })}
          </View>
          <AvanceGuia guia={LAB_GUIA_ID} titulos={ETAPAS_LAB.map((e) => e.titulo)} />
        </Glass>

        {/* Diagrama de la red aislada */}
        <Glass raised style={{ borderRadius: 24, padding: 14, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <T size={13} weight="bold">La red cerrada del laboratorio</T>
            <View style={{ borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, borderWidth: 1, borderColor: '#e0483e' }}>
              <T size={10} weight="semibold" style={{ color: '#e0483e' }}>✕ internet</T>
            </View>
          </View>

          <View style={{ alignItems: 'center', gap: 0 }}>
            <View style={{ borderRadius: 14, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: pal.surface2, borderWidth: 1, borderColor: pal.ink }}>
              <T size={12} weight="bold" style={{ textAlign: 'center' }}>PUENTE {RED_LAB.puente} · SIN SALIDA</T>
            </View>
            {/* Conexiones dibujadas con vistas (sin librerías externas) */}
            <View style={{ width: 2, height: 12, backgroundColor: pal.line }} />
            <View style={{ alignSelf: 'stretch', marginHorizontal: '16.66%', height: 2, backgroundColor: pal.line }} />
            <View style={{ alignSelf: 'stretch', flexDirection: 'row', marginHorizontal: '16.66%', height: 12, justifyContent: 'space-between' }}>
              <View style={{ width: 2, height: 12, backgroundColor: pal.line }} />
              <View style={{ width: 2, height: 12, backgroundColor: pal.line, marginLeft: '50%' }} />
            </View>
            <View style={{ alignSelf: 'stretch', flexDirection: 'row', gap: 8, marginTop: -12 }}>
              {nodos.map((n) => {
                const st = estadoDeNodo(n.id);
                const sel = nodoSel === n.id;
                return (
                  <Pressable
                    key={n.id}
                    onPress={() => setNodoSel(sel ? null : n.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`${n.titulo}, IP ${n.ip}. Tocar para ver qué hace.`}
                    style={({ pressed }) => ({
                      flex: 1,
                      borderRadius: 16,
                      padding: 10,
                      backgroundColor: pal.surface2,
                      borderWidth: sel ? 2 : 1,
                      borderColor: sel ? pal.ink : n.color,
                      gap: 4,
                      opacity: pressed ? 0.8 : 1,
                    })}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      {st !== null ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: st ? '#34c759' : '#8e8e93' }} /> : null}
                      <T size={11} weight="semibold" numberOfLines={2} style={{ flex: 1 }}>{n.titulo}</T>
                    </View>
                    <T size={11} weight="mono" style={{ fontFamily: fonts.mono }}>{n.ip}</T>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {nodoSel ? (
            (() => {
              const n = nodos.find((x) => x.id === nodoSel)!;
              return (
                <View style={{ borderRadius: 14, padding: 10, backgroundColor: pal.bg, borderWidth: 1, borderColor: pal.line, gap: 5 }}>
                  <T size={13} weight="semibold">{n.titulo} · {n.ip}</T>
                  <T size={12}>{n.queHace}</T>
                  <T size={12} tone="muted"><T size={12} weight="semibold">Con quién habla: </T>{n.conQuien}</T>
                  <T size={12} tone="muted"><T size={12} weight="semibold">Por qué está aislado: </T>{n.limite}</T>
                </View>
              );
            })()
          ) : (
            <T size={11} tone="muted" style={{ textAlign: 'center' }}>Toca una máquina para ver qué hace y con quién habla.</T>
          )}
        </Glass>

        {/* Calculadora de RAM */}
        <Glass raised style={{ borderRadius: 24, padding: 14, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <T size={14} weight="bold">¿Cabe en tu PC?</T>
            <T size={11} tone="muted">RAM del PC de laboratorio</T>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {RAM_OPCIONES.map((gb) => {
              const activo = ramGb === gb;
              return (
                <Pill key={gb} small primary={activo} label={`${gb} GB`} onPress={() => useProxmoxAjustes.getState().setRamGb(gb)} />
              );
            })}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {PERFILES_RAM.map((p) => (
              <Pill
                key={p.id}
                small
                primary={perfilRam === p.id}
                label={p.id === 'video' ? 'Completo (video)' : p.id === 'ahorro' ? 'PC justo' : 'Dos objetivos'}
                onPress={() => useProxmoxAjustes.getState().setPerfilRam(p.id)}
              />
            ))}
          </View>
          <T size={11} tone="muted">{PERFILES_RAM.find((p) => p.id === perfilRam)?.detalle}</T>
          <View style={{ height: 16, borderRadius: 8, overflow: 'hidden', flexDirection: 'row', backgroundColor: pal.surface2, borderWidth: 1, borderColor: pal.line }}>
            {ram.partes.map((p, i) => {
              const pct = Math.min(100, Math.max(0, (p.gb / Math.max(ram.ramGb, ram.usadoGb, 1)) * 100));
              return <View key={`${p.nombre}-${i}`} style={{ width: `${pct}%`, height: '100%', backgroundColor: p.color }} />;
            })}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {ram.partes.map((p, i) => (
              <View key={`${p.nombre}-l-${i}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: p.color }} />
                <T size={11} tone="muted">{p.nombre} {p.gb}</T>
              </View>
            ))}
          </View>
          <T size={12} weight="semibold" style={{ color: ram.estado === 'no-cabe' ? '#e0483e' : ram.estado === 'justo' ? '#c47d00' : '#1f9d4d' }}>
            {ram.mensaje}
          </T>
        </Glass>

        {/* Guía paso a paso de la etapa elegida */}
        <View style={{ gap: 8 }}>
          <SectionLabel>{`Paso ${etapaActual.n} de 6 · ${etapaActual.detalle}`}</SectionLabel>
          <PasoTarjeta
            key={etapaActual.n}
            guia={LAB_GUIA_ID}
            n={etapaActual.n}
            total={ETAPAS_LAB.length}
            titulo={etapaActual.titulo}
            detalle={etapaActual.detalle}
          >
            <View style={{ gap: 12 }}>
              {subpasos.map((sp) => (
                <View key={sp.id} style={{ gap: 6 }}>
                  <SubPaso id={sp.id} titulo={sp.titulo} />
                  {sp.texto ? <T size={13}>{sp.texto}</T> : null}
                  {sp.comandos?.map((c, idx) => (
                    <View key={idx} style={{ gap: 4 }}>
                      {c.etiqueta ? <T size={11} weight="semibold" tone="muted">{c.etiqueta}</T> : null}
                      <Comando texto={c.texto} etiqueta="Copiar" onCopiar={() => copiar(c.texto)} />
                      {c.nota ? <T size={11} tone="muted">{c.nota}</T> : null}
                    </View>
                  ))}
                  {sp.enlaces?.length ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {sp.enlaces.map((en) => (
                        <Pill key={en.url} small label={`↗ ${en.etiqueta}`} onPress={() => abrirEnlace(en.url)} />
                      ))}
                    </View>
                  ) : null}
                  {sp.aviso ? (
                    <View style={{ borderRadius: 12, padding: 9, backgroundColor: pal.surface2, borderLeftWidth: 3, borderLeftColor: pal.ink }}>
                      <T size={12}>{sp.aviso}</T>
                    </View>
                  ) : null}
                </View>
              ))}

              {etapaSel === 4 ? (
                <View style={{ gap: 6, borderTopWidth: 1, borderTopColor: pal.line, paddingTop: 10 }}>
                  <T size={12} weight="semibold">Objetivo que estás montando ahora:</T>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {OBJETIVOS_ORDEN.map((id) => (
                      <Pill key={id} small primary={objetivo === id} label={`${OBJETIVOS[id].emoji} ${OBJETIVOS[id].corto}`} onPress={() => useProxmoxAjustes.getState().setObjetivo(id)} />
                    ))}
                  </View>
                  <T size={12}>{OBJETIVOS[objetivo].descripcion} {OBJETIVOS[objetivo].webNota}</T>
                  <T size={11} tone="muted">{OBJETIVOS[objetivo].licencia}</T>
                </View>
              ) : null}

              {etapaSel === 6 ? (
                <Pill small primary label="Bajar a los ejercicios de defensor ↓" onPress={() => scrollRef.current?.scrollTo({ y: Math.max(0, yEjercicios - 12), animated: true })} />
              ) : null}
            </View>
          </PasoTarjeta>

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <Pill small disabled={etapaSel <= 1} label="← Etapa anterior" onPress={() => setEtapaSel((n) => Math.max(1, n - 1))} />
            {etapaSel < 6 ? <Pill small primary label={`Siguiente: ${ETAPAS_LAB[etapaSel]?.corto ?? ''} →`} onPress={() => setEtapaSel((n) => Math.min(6, n + 1))} /> : null}
          </View>
        </View>

        {/* Panel Proxmox */}
        <ProxmoxPanel onVmsChange={onVms} />

        {/* Entrenar como defensor */}
        <View onLayout={(e) => setYEjercicios(e.nativeEvent.layout.y)} style={{ gap: 8 }}>
          <SectionLabel>Entrenar como defensor</SectionLabel>
          <Glass raised style={{ borderRadius: 24, padding: 14, gap: 12 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {EJERCICIOS_LAB.map((e) => (
                <Pill
                  key={e.id}
                  small
                  primary={ejercicio.id === e.id}
                  label={`Ejercicio ${e.id}${ejerciciosHechos.includes(e.id) ? ' ✓' : ''}`}
                  onPress={() => setEjSel(e.id)}
                />
              ))}
            </View>
            <T size={15} weight="bold">{ejercicio.titulo}</T>
            <T size={14} weight="semibold" tone="ink">{ejercicio.pregunta}</T>

            <View style={{ gap: 6 }}>
              {ejercicio.comoSeHace.map((paso, idx) => (
                <View key={idx} style={{ flexDirection: 'row', gap: 8 }}>
                  <T size={12} weight="bold" style={{ width: 22 }}>{idx + 1})</T>
                  <T size={12} style={{ flex: 1 }}>{paso}</T>
                </View>
              ))}
            </View>

            <View style={{ gap: 6 }}>
              <Comando texto={comandoPruebaEjercicio(ejercicio.id, objetivo)} onCopiar={() => copiar(comandoPruebaEjercicio(ejercicio.id, objetivo), 'Pégalo en la terminal de Kali.')} etiqueta="Copiar" />
              {ejercicio.id === 1 ? (
                <>
                  <T size={11} tone="muted">Si la regla 100100 necesita eventos de autenticación FTP y tu rsyslog solo manda access.log, manda también auth.log (añade a rsyslog «auth,authpriv.* @10.10.0.30:514»): {ejercicio.reglaNota}</T>
                  <T size={11} weight="semibold">Extra para probar la regla 100100 (8 sesiones FTP):</T>
                  <Comando texto={comandoSesionesFtp()} onCopiar={() => copiar(comandoSesionesFtp(), 'Pégalo en Kali tras instalar la regla 100100.')} etiqueta="Copiar" />
                </>
              ) : null}
            </View>

            <View style={{ gap: 6 }}>
              <T size={12} weight="semibold">Lo que ya trae Wazuh 4.14 (comprobado en su ruleset oficial):</T>
              {ejercicio.alertas.map((a, i) => (
                <View key={i} style={{ borderRadius: 12, padding: 9, backgroundColor: pal.surface2, borderWidth: 1, borderColor: pal.line, gap: 2 }}>
                  <T size={11} weight="semibold" style={{ color: '#c47d00' }}>⚠ {a.nivel}</T>
                  <T size={12}>{a.texto}</T>
                </View>
              ))}
              <View style={{ borderRadius: 12, padding: 9, backgroundColor: pal.surface2, borderLeftWidth: 3, borderLeftColor: '#e0483e' }}>
                <T size={12}><T size={12} weight="semibold">✕ Punto ciego: </T>{ejercicio.puntoCiego}</T>
              </View>
            </View>

            <View style={{ gap: 8 }}>
              <T size={12} weight="semibold">Tu regla propia (Wazuh, `{ejercicio.reglaXml.split('id="')[1]?.split('"')[0]}`):</T>
              <Comando texto={ejercicio.reglaXml} onCopiar={() => copiar(ejercicio.reglaXml, 'XML de la regla copiado.')} etiqueta="Copiar XML" />
              <Comando
                texto={comandoInstalarRegla(ejercicio.reglaXml, idRegla)}
                onCopiar={() => copiar(comandoInstalarRegla(ejercicio.reglaXml, idRegla), 'Pégalo en la consola de la VM de Wazuh: la instala, comprueba sintaxis y reinicia.')}
                etiqueta="Copiar instalador"
              />
              <T size={11} tone="muted">
                El bloque «Instalador en Wazuh» se pega en la consola de Wazuh (no en Kali): guarda copia de seguridad de {`local_rules.xml`}, pone o actualiza solo la regla {idRegla}, prueba la sintaxis con `wazuh-analysisd -t` y solo reinicia si no hay errores. Si ya la tenías, la reemplaza sin duplicarla.
              </T>
              {ejercicio.id === 3 ? (
                <View style={{ gap: 6 }}>
                  <T size={11} tone="muted">Referencia oficial para probar reglas sin provocar tráfico (Logtest) y para Active Response:</T>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    <Pill small label="↗ Logtest y reglas Wazuh" onPress={() => abrirEnlace(ENLACES_OFICIALES.wazuhRulesDoc)} />
                    <Pill small label="↗ Active Response (bloqueo automático)" onPress={() => abrirEnlace(ENLACES_OFICIALES.wazuhActiveResponse)} />
                  </View>
                </View>
              ) : null}
            </View>

            <Pill
              primary={ejerciciosHechos.includes(ejercicio.id)}
              label={ejerciciosHechos.includes(ejercicio.id) ? `${ejercicio.botonExito} (tocar para desmarcar)` : ejercicio.botonExito}
              onPress={() => useProxmoxAjustes.getState().alternarEjercicio(ejercicio.id)}
            />
          </Glass>
        </View>

        <View style={{ borderRadius: 16, padding: 12, backgroundColor: pal.surface2, borderWidth: 1, borderColor: pal.line }}>
          <T size={12} weight="semibold" style={{ textAlign: 'center' }}>Solo máquinas tuyas o con permiso escrito. Este laboratorio no tiene salida a internet.</T>
        </View>
      </ScrollView>
    </Screen>
  );
}
