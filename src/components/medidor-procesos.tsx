/**
 * P131: «Procesos N / 32». Android mata con SIGKILL (137) a la app que pasa de 32 procesos; aquí se ve cuántos hay en Debian, se
 * cierran los huérfanos y se explica cómo quitar el límite por ADB.
 */
import { linuxRun, linuxState } from '@pyrohorns/llama/src/terminal';
import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Collapsible, Item } from '@/components/list';
import { Chip, Pill } from '@/components/premium';
import { T } from '@/components/text';
import { BarraViva } from '@/components/vivo';
import { GUIA_ADB, LIMITE_PROCESOS, contarProcesosScript, leerConteoProcesos, leerLimpieza, limpiarHuerfanosScript, nivelDeProcesos, type ConteoProcesos } from '@/lib/salida-agente';

const COLOR = { bien: '#3DDC97', atento: '#FFB347', peligro: '#FF5C5C' } as const;

export function MedidorProcesos() {
  const [c, setC] = useState<ConteoProcesos | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState('');
  const [guia, setGuia] = useState(false);
  const instalado = linuxState('debian').installed;

  const medir = useCallback(async () => {
    if (!instalado) return;
    setOcupado(true);
    try {
      setC(leerConteoProcesos(String(await linuxRun(contarProcesosScript(), false, 15))));
    } catch {
      setAviso('No se pudo medir.');
    } finally {
      setOcupado(false);
    }
  }, [instalado]);
  useEffect(() => void medir(), [medir]);

  const limpiar = async () => {
    setOcupado(true);
    try {
      const r = leerLimpieza(String(await linuxRun(limpiarHuerfanosScript(), false, 40)));
      setAviso(r.cerrados ? `Cerré ${r.cerrados} ${r.cerrados === 1 ? 'proceso sobrante' : 'procesos sobrantes'}.` : 'No había procesos sobrantes que cerrar.');
      await medir();
    } catch {
      setAviso('No se pudo limpiar.');
    } finally {
      setOcupado(false);
    }
  };

  const nivel = c ? nivelDeProcesos(c.total) : 'bien';
  return (
    <Item icon="chip" title="Procesos en Debian" subtitle={c ? `${c.total} de ${LIMITE_PROCESOS} que Android permite` : instalado ? 'Midiendo…' : 'Falta instalar Debian'}>
      <View style={{ marginTop: 10, gap: 8 }}>
        {c ? (
          <>
            <BarraViva percent={Math.min(100, (c.total / LIMITE_PROCESOS) * 100)} color={COLOR[nivel]} />
            <T size={12} tone="muted">{`Chromium ${c.chromium} · Claude ${c.claude} · sin recoger ${c.zombis}. ${nivel === 'peligro' ? 'Cerca del tope: Android puede cerrar un agente (código 137).' : nivel === 'atento' ? 'Va subiendo: conviene limpiar antes de un trabajo largo.' : 'Hay margen.'}`}</T>
          </>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Pill small label={ocupado ? 'Midiendo…' : 'Medir'} disabled={ocupado || !instalado} onPress={() => void medir()} />
          <Pill small primary label="Limpiar ahora" disabled={ocupado || !instalado} onPress={() => void limpiar()} />
        </View>
        {aviso ? <T size={12}>{aviso}</T> : null}
        <Collapsible title="Quitar el límite con ADB (la solución de fondo)" open={guia} onToggle={() => setGuia(!guia)}>
          <View style={{ padding: 12, gap: 8 }}>
            <T size={12} tone="muted">Desde un computador con el teléfono conectado (USB o «Depuración inalámbrica»). Se deshace al reiniciar el teléfono: hay que repetirlo.</T>
            {GUIA_ADB.map((p) => (
              <View key={p.titulo} style={{ gap: 4 }}>
                <T size={12} weight="semibold">{`${p.titulo} (${p.para})`}</T>
                <T size={12} style={{ fontFamily: 'monospace' }} selectable>{p.comando}</T>
                {p.comando.startsWith('adb ') ? <View style={{ flexDirection: 'row' }}><Chip label="Copiar" soft onPress={() => void Clipboard.setStringAsync(p.comando).then(() => Alert.notice('Copiado'))} /></View> : null}
              </View>
            ))}
          </View>
        </Collapsible>
      </View>
    </Item>
  );
}
