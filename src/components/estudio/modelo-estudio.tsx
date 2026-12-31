/**
 * P061 (D): «Estudia con…» de un cuaderno o asignatura. Una ficha que dice el modelo y, al tocarla, la rueda de modelos (la misma del
 * Taller y del chat general). En «Automático»: OpenCode (tu suscripción) → Claude Code → el modelo del chat.
 */
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Glass } from '@/components/glass';
import { ModelWheelPicker } from '@/components/model-wheel';
import { Chip } from '@/components/premium';
import { T } from '@/components/text';
import { etiquetaEstudio, ESTUDIO_AUTO } from '@/lib/estudio-modelo';
import { opciones } from '@/lib/estudio-run';
import { useEstudioModelo } from '@/store/estudio-modelo';
import { useLocalAgents } from '@/store/local-agents';

export function ModeloEstudio({ nombre }: { nombre: string }) {
  const elegido = useEstudioModelo((s) => s.por[nombre] ?? ESTUDIO_AUTO);
  const openCode = useLocalAgents((s) => s.openCode);
  const [abierto, setAbierto] = useState(false);
  // Se recalcula al abrir (mira si OpenCode y Claude Code están instalados) y cuando llegan los modelos de OpenCode.
  const lista = useMemo(() => opciones(), [abierto, openCode]); // eslint-disable-line react-hooks/exhaustive-deps
  const actual = lista.find((o) => o.id === elegido);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        <Chip label={`🧠 Estudia con: ${etiquetaEstudio(elegido, lista)} ${abierto ? '▴' : '▾'}`} soft={!abierto} onPress={() => setAbierto((v) => !v)} />
      </View>
      {abierto ? (
        <Glass raised style={{ borderRadius: 20, padding: 12, gap: 8 }}>
          <T size={12} tone="muted">Lo usan el chat, el estudio, las guías, el podcast y el video de este cuaderno. Con OpenCode o Claude Code lee mucho más de tu material.</T>
          <ModelWheelPicker title="Modelo para estudiar" options={lista} value={elegido} onChange={(id) => useEstudioModelo.getState().elegir(nombre, id)} />
          {actual?.hint ? <T size={11} tone="muted">{elegido === ESTUDIO_AUTO ? `Orden: ${actual.hint}` : actual.hint}</T> : null}
        </Glass>
      ) : null}
    </View>
  );
}
