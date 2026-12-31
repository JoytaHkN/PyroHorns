/**
 * P066: «Tus máquinas» — panel Proxmox desde el teléfono (ver estado, 📸 instantánea, ↩ volver a una instantánea, ⏻ encender/apagar
 * y 🌐 abrir el tablero Wazuh). La llave se guarda cifrada (expo-secure-store); las llamadas se hacen desde el Debian de la app.
 */
import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { GlassInput, Pill } from '@/components/premium';
import { T } from '@/components/text';
import {
  borrarTokenProxmox,
  crearSnapshotVm,
  encenderOApagarVm,
  guardarTokenProxmox,
  listarVmsProxmox,
  revertirVm,
  snapshotsDeVm,
} from '@/lib/proxmox-cliente';
import {
  PVE_ROL,
  PVE_USUARIO,
  normalizarBaseUrl,
  nombreSnapshotSugerido,
  validarConexion,
  validarNombreSnapshot,
  type NodoProxmox,
  type VmProxmox,
} from '@/lib/proxmox';
import { PVE_COMANDOS_USUARIO } from '@/lib/laboratorio-casa';
import { useProxmoxAjustes } from '@/store/proxmox';
import { usePalette } from '@/theme/use-palette';

export function ProxmoxPanel({ onVmsChange }: { onVmsChange?: (vms: VmProxmox[]) => void }) {
  const pal = usePalette();
  const url = useProxmoxAjustes((s) => s.url);
  const tokenId = useProxmoxAjustes((s) => s.tokenId);
  const urlWazuh = useProxmoxAjustes((s) => s.urlWazuh);
  const tieneToken = useProxmoxAjustes((s) => s.tieneToken);

  const [editando, setEditando] = useState(false);
  const [fUrl, setFUrl] = useState(url);
  const [fTokenId, setFTokenId] = useState(tokenId || 'pyro-lab@pve!telefono');
  const [fSecreto, setFSecreto] = useState('');
  const [fWazuh, setFWazuh] = useState(urlWazuh);

  const [vms, setVms] = useState<VmProxmox[]>([]);
  const [nodos, setNodos] = useState<NodoProxmox[]>([]);
  const [cargando, setCargando] = useState(false);
  const [ocupada, setOcupada] = useState<string | null>(null); // clave vmid o 'guardar'
  const [error, setError] = useState<string | null>(null);
  const [snapVm, setSnapVm] = useState<number | null>(null); // vmid con caja de nombre de instantánea abierta
  const [snapNombre, setSnapNombre] = useState('');
  const [ayudaPermisos, setAyudaPermisos] = useState(false);
  const montado = useRef(true);
  const refrescando = useRef(false);

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);

  const onVmsRef = useRef(onVmsChange);
  onVmsRef.current = onVmsChange;

  const refrescar = useCallback(async (silencioso = false) => {
    if (refrescando.current) return;
    const conn = { url: normalizarBaseUrl(useProxmoxAjustes.getState().url), tokenId: useProxmoxAjustes.getState().tokenId };
    if (!conn.url || !conn.tokenId) return;
    refrescando.current = true;
    if (!silencioso && montado.current) setCargando(true);
    try {
      const r = await listarVmsProxmox(conn);
      if (!montado.current) return;
      if (r.ok) {
        setVms(r.vms);
        setNodos(r.nodos);
        setError(null);
        onVmsRef.current?.(r.vms);
      } else {
        setError(r.mensaje);
        if (r.sinToken) setEditando(true);
      }
    } finally {
      refrescando.current = false;
      if (montado.current) setCargando(false);
    }
  }, []);

  useEffect(() => {
    if (url && tokenId && tieneToken) void refrescar(true);
  }, [url, tokenId, tieneToken, refrescar]);

  const guardar = async () => {
    const v = validarConexion(fUrl, fTokenId);
    if (!v.ok) return Alert.alert('Revisa la conexión', v.error);
    if (!fSecreto.trim() && !tieneToken) return Alert.alert('Falta el secreto', 'Pega el «Token Value» que te mostró Proxmox al crear la llave.');
    setOcupada('guardar');
    try {
      if (fSecreto.trim()) {
        await guardarTokenProxmox(fSecreto);
        useProxmoxAjustes.getState().marcarToken(true);
      }
      useProxmoxAjustes.getState().guardarConexion({
        url: v.base,
        tokenId: fTokenId.trim(),
        urlWazuh: fWazuh.trim(),
      });
      setFUrl(v.base);
      setFSecreto('');
      setEditando(false);
      setError(null);
      Alert.notice('Llave guardada', 'Conectando con Proxmox desde Debian…');
      void refrescar();
    } catch (e) {
      Alert.alert('No se pudo guardar cifrada', e instanceof Error ? e.message : 'Inténtalo otra vez.');
    } finally {
      if (montado.current) setOcupada(null);
    }
  };

  const olvidar = () => {
    Alert.alert('¿Olvidar la llave de Proxmox?', 'Se borrará el secreto guardado cifrado en este teléfono y se quitará la dirección guardada.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Olvidar llave',
        style: 'destructive',
        onPress: () => {
          void borrarTokenProxmox().then(() => {
            useProxmoxAjustes.getState().marcarToken(false);
            useProxmoxAjustes.getState().guardarConexion({ url: '', tokenId: '', urlWazuh: '' });
            setVms([]);
            setNodos([]);
            setFUrl('');
            setFSecreto('');
            setError(null);
            setEditando(true);
            onVmsChange?.([]);
          });
        },
      },
    ]);
  };

  const connActual = () => ({ url: normalizarBaseUrl(url), tokenId });

  const hacerAccion = async (vm: VmProxmox, accion: 'start' | 'shutdown' | 'stop') => {
    setOcupada(`${vm.vmid}-${accion}`);
    setError(null);
    const r = await encenderOApagarVm(connActual(), vm, accion);
    if (montado.current) {
      setOcupada(null);
      if (r.ok) {
        Alert.notice(accion === 'start' ? 'Encendiendo' : 'Apagando', r.mensaje);
        setTimeout(() => void refrescar(true), accion === 'start' ? 3500 : 4500);
        setTimeout(() => void refrescar(true), 9000);
      } else {
        setError(r.mensaje);
      }
    }
  };

  const pedirApagado = (vm: VmProxmox) => {
    Alert.alert(`Apagar «${vm.nombre}»`, 'Normal la apaga como un reinicio seguro; forzado corta como quitar el cable.', [
      { text: 'Apagado normal', onPress: () => void hacerAccion(vm, 'shutdown') },
      {
        text: 'Apagado forzado',
        style: 'destructive',
        onPress: () =>
          Alert.alert('¿Cortar corriente a «' + vm.nombre + '»?', 'Se puede perder trabajo sin guardar dentro de la máquina.', [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Cortar corriente', style: 'destructive', onPress: () => void hacerAccion(vm, 'stop') },
          ]),
      },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  };

  const abrirCrearSnapshot = (vm: VmProxmox) => {
    setSnapVm(snapVm === vm.vmid ? null : vm.vmid);
    setSnapNombre(nombreSnapshotSugerido('limpio'));
  };

  const crearSnap = async (vm: VmProxmox) => {
    const v = validarNombreSnapshot(snapNombre);
    if (!v.ok) return Alert.alert('Nombre no válido', v.error);
    setOcupada(`${vm.vmid}-snap`);
    setError(null);
    const r = await crearSnapshotVm(connActual(), vm, v.nombre);
    if (!montado.current) return;
    setOcupada(null);
    if (r.ok) {
      setSnapVm(null);
      Alert.notice('📸 Lista', r.mensaje);
      void refrescar(true);
    } else {
      setError(r.mensaje);
      Alert.alert('No se pudo hacer la instantánea', r.mensaje);
    }
  };

  const lanzarRollback = async (vm: VmProxmox, snapNombreElegido: string, arrancar: boolean, forzar = false) => {
    setOcupada(`${vm.vmid}-rb`);
    setError(null);
    const r = await revertirVm(connActual(), vm, snapNombreElegido, { arrancarDespues: arrancar, forzarApagado: forzar });
    if (!montado.current) return;
    setOcupada(null);
    if (r.ok) {
      Alert.notice('↩ Vuelta atrás hecha', r.mensaje);
      setTimeout(() => void refrescar(true), 4000);
      void refrescar(true);
    } else if (r.necesitaForzar) {
      Alert.alert('La máquina tarda en apagarse', r.mensaje, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Revertir con apagado forzado', style: 'destructive', onPress: () => void lanzarRollback(vm, snapNombreElegido, arrancar, true) },
      ]);
    } else {
      setError(r.mensaje);
      Alert.alert('No se pudo volver atrás', r.mensaje);
    }
  };

  const elegirSnapshotYRevertir = async (vm: VmProxmox) => {
    setOcupada(`${vm.vmid}-list-snaps`);
    const r = await snapshotsDeVm(connActual(), vm);
    if (!montado.current) return;
    setOcupada(null);
    if (!r.ok) {
      setError(r.mensaje);
      return Alert.alert('No pude leer las instantáneas', r.mensaje);
    }
    if (!r.snapshots.length) {
      return Alert.alert('Sin instantáneas todavía', `«${vm.nombre}» no tiene instantáneas. Haz una con 📸 antes de empezar a practicar.`);
    }
    const botones = r.snapshots.slice(0, 6).map((s) => ({
      text: s.nombre,
      onPress: () => {
        Alert.alert(
          `¿Volver «${vm.nombre}» a «${s.nombre}»?`,
          `Se pierde lo cambiado después de esa instantánea.${vm.encendida ? ' Ahora está encendida: primero se apagará sola.' : ''}`,
          [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Revertir y dejar apagada', onPress: () => void lanzarRollback(vm, s.nombre, false) },
            { text: 'Revertir y arrancar', onPress: () => void lanzarRollback(vm, s.nombre, true) },
          ],
        );
      },
    }));
    Alert.alert(`↩ ¿A qué punto volver en «${vm.nombre}»?`, 'Te muestro las más recientes. La que quieras y luego confirmas.', [
      ...botones,
      { text: 'Cancelar', style: 'cancel' },
    ]);
  };

  const abrirWazuh = async () => {
    const w = urlWazuh.trim() || fWazuh.trim();
    if (!w) {
      Alert.alert(
        '¿Dónde está el tablero de Wazuh?',
        'Pon arriba, en «Dirección web de Wazuh», la dirección que el teléfono sí alcanza (la IP de la segunda tarjeta de Wazuh en tu red de casa, por ejemplo https://192.168.1.60). La red aislada 10.10.0.30 es solo interna del laboratorio y el teléfono no entra en ella.',
      );
      setEditando(true);
      return;
    }
    const urlFinal = /^https?:\/\//i.test(w) ? w : `https://${w}`;
    try {
      await Linking.openURL(urlFinal);
    } catch {
      Alert.alert('No se pudo abrir el navegador', urlFinal);
    }
  };

  const encendidas = vms.filter((v) => v.encendida).length;
  const mostrarFormulario = editando || !url || !tokenId || !tieneToken;

  return (
    <Glass raised style={{ borderRadius: 24, padding: 14, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <View style={{ flex: 1, gap: 2 }}>
          <T size={16} weight="bold">Tus máquinas</T>
          <T size={11} tone="muted">
            {mostrarFormulario
              ? 'Desde el teléfono, por tu Wi-Fi o Tailscale (a través de Debian)'
              : `${encendidas} de ${vms.length} encendidas · llave ${tokenId} cifrada en este teléfono`}
          </T>
        </View>
        {!mostrarFormulario ? (
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            <Pill small label={cargando ? 'Mirando…' : '↻ Actualizar'} disabled={cargando} onPress={() => void refrescar()} />
            <Pill small label="Llave" onPress={() => { setFUrl(url); setFTokenId(tokenId); setFWazuh(urlWazuh); setEditando((v) => !v); }} />
          </View>
        ) : null}
      </View>

      {mostrarFormulario ? (
        <View style={{ gap: 10 }}>
          <GlassInput label="Dirección de Proxmox" value={fUrl} onChangeText={setFUrl} placeholder="192.168.1.50" autoCapitalize="none" autoCorrect={false} keyboardType="url" />
          <GlassInput label="Token ID (usuario@reino!nombre)" value={fTokenId} onChangeText={setFTokenId} placeholder={ 'pyro-lab@pve!telefono'} autoCapitalize="none" autoCorrect={false} />
          <GlassInput
            label="Token Secret (se guarda cifrado)"
            value={fSecreto}
            onChangeText={setFSecreto}
            placeholder={tieneToken ? 'Ya hay una llave guardada; escribe solo si la cambias' : 'Pega aquí el Token Value'}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
          />
          <GlassInput label="Dirección web de Wazuh (para 🌐, opcional)" value={fWazuh} onChangeText={setFWazuh} placeholder="https://192.168.1.60" autoCapitalize="none" autoCorrect={false} keyboardType="url" />
          <T size={11} tone="muted">
            Usa el usuario limitado del paso 1-D (sin llave de root). El secreto va a la caja fuerte del teléfono (nunca a notas, ajustes normales ni diagnóstico) y Proxmox se consulta desde el Debian de la app, así que el certificado autofirmado de Proxmox funciona sin problemas.
          </T>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <Pill small primary label={ocupada === 'guardar' ? 'Guardando…' : 'Guardar y conectar'} disabled={ocupada === 'guardar'} onPress={() => void guardar()} />
            <Pill small label="Ver orden para crear la llave" onPress={() => setAyudaPermisos((v) => !v)} />
            {(url || tieneToken) ? <Pill small danger label="Olvidar llave" onPress={olvidar} /> : null}
          </View>
          {ayudaPermisos ? (
            <View style={{ gap: 6 }}>
              <T size={12} tone="muted">
                Pégalo en la Shell de Proxmox (web → tu nodo → Shell, con root). Crea el rol «{PVE_ROL}» con VM.Audit, VM.PowerMgmt, VM.Snapshot y VM.Snapshot.Rollback, y el usuario «{PVE_USUARIO}» con su token:
              </T>
              <T size={11} selectable style={{ fontFamily: 'monospace' }}>{PVE_COMANDOS_USUARIO}</T>
              <Pill small label="⧉ Copiar orden completa" onPress={() => { void Clipboard.setStringAsync(PVE_COMANDOS_USUARIO).then(() => Alert.notice('Copiado')); }} />
            </View>
          ) : null}
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          {nodos.length ? (
            <T size={11} tone="muted">
              {nodos.map((n) => `${n.nombre}: ${Math.round(n.memMb / 1024)} de ${Math.round(n.maxMemMb / 1024)} GB RAM en uso`).join(' · ')}
            </T>
          ) : null}
          {error ? (
            <View style={{ borderRadius: 14, padding: 10, backgroundColor: pal.surface2, borderWidth: 1, borderColor: pal.line, gap: 8 }}>
              <T size={12}>{error}</T>
              {error.includes('prohib') || error.includes('permiso') || error.includes('403') ? (
                <Pill small label="Copiar orden para corregir permisos" onPress={() => { void Clipboard.setStringAsync(PVE_COMANDOS_USUARIO).then(() => Alert.notice('Copiado', 'Si el rol ya existe, usa la línea «pveum role modify…» que te indicamos arriba.')); }} />
              ) : null}
            </View>
          ) : null}
          {!vms.length && !cargando && !error ? <T size={12} tone="muted">Todavía no hay máquinas visibles. ¿Ya creaste Kali u otro objetivo en Proxmox? Pulsa «Actualizar».</T> : null}

          {vms.map((vm) => {
            const trabajoEnCurso = ocupada?.startsWith(`${vm.vmid}-`) ?? false;
            const esWazuh = vm.nombre.toLowerCase().includes('wazuh');
            return (
              <View key={`${vm.node}-${vm.tipo}-${vm.vmid}`} style={{ borderRadius: 18, padding: 12, backgroundColor: pal.surface2, borderWidth: 1, borderColor: pal.line, gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: vm.encendida ? '#34c759' : '#8e8e93' }} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <T size={14} weight="semibold">
                      {vm.tipo === 'lxc' ? '📦' : '🖥'} {vm.nombre}
                    </T>
                    <T size={11} tone="muted">
                      {vm.encendida ? `Encendida · ${vm.ramMb} MB` : 'Apagada'} · VM {vm.vmid} ({vm.tipo}) en {vm.node}
                    </T>
                  </View>
                  <T size={11} tone="muted">{vm.estado}</T>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  <Pill small label={ocupada === `${vm.vmid}-snap` ? '…' : '📸'} onPress={() => abrirCrearSnapshot(vm)} disabled={trabajoEnCurso} />
                  <Pill small label={ocupada === `${vm.vmid}-rb` || ocupada === `${vm.vmid}-list-snaps` ? '↩…' : '↩'} onPress={() => void elegirSnapshotYRevertir(vm)} disabled={trabajoEnCurso} />
                  {vm.encendida ? (
                    <Pill small label={ocupada?.startsWith(`${vm.vmid}-s`) || ocupada?.startsWith(`${vm.vmid}-shutdown`) ? '⏻…' : '⏻'} onPress={() => pedirApagado(vm)} disabled={trabajoEnCurso} />
                  ) : (
                    <Pill small label={ocupada === `${vm.vmid}-start` ? '⏻…' : '⏻'} onPress={() => void hacerAccion(vm, 'start')} disabled={trabajoEnCurso} />
                  )}
                  {esWazuh || urlWazuh.trim() ? <Pill small label="🌐" onPress={() => void abrirWazuh()} /> : null}
                </View>
                {snapVm === vm.vmid ? (
                  <View style={{ gap: 6, marginTop: 2 }}>
                    <GlassInput label={`Nombre de la instantánea en ${vm.nombre}`} value={snapNombre} onChangeText={setSnapNombre} autoCapitalize="none" autoCorrect={false} />
                    <T size={10} tone="muted">Instantánea de disco (sin volcar la RAM: más rápida y no llena el disco con gigabytes de memoria). Si la haces con la VM encendida, al volver arrancará desde el arranque del sistema.</T>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <Pill small primary label="Crear 📸" onPress={() => void crearSnap(vm)} disabled={trabajoEnCurso} />
                      <Pill small label="Cancelar" onPress={() => setSnapVm(null)} />
                    </View>
                  </View>
                ) : null}
              </View>
            );
          })}

          <T size={10} tone="muted">📸 instantánea · ↩ volver a la última (o a otra) · ⏻ encender o apagar · 🌐 abrir el tablero</T>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <Pill small label="🌐 Tablero de Wazuh" onPress={() => void abrirWazuh()} />
            {urlWazuh.trim() ? (
              <Pressable onPress={() => { setFWazuh(urlWazuh); setFUrl(url); setFTokenId(tokenId); setEditando(true); }} hitSlop={6}>
                <T size={11} tone="muted">Cambiar dirección del tablero</T>
              </Pressable>
            ) : null}
          </View>
        </View>
      )}
    </Glass>
  );
}
