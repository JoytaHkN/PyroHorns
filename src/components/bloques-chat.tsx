/**
 * Tarjetas de los bloques de los agentes (pedido del 2026-12-30, «como ChatGPT»): las preguntas para contestar tocando, con la
 * recomendada ya marcada y «Enviar respuestas», y el botón de la vista previa (maqueta HTML) de un cambio. La lectura de los
 * bloques está en `lib/bloques-chat.ts`.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { alternar, eleccionInicial, textoRespuestas, type Pregunta } from '@/lib/bloques-chat';
import { tapFeedback } from '@/lib/haptic';
import { usePalette } from '@/theme/use-palette';
import { Glass } from './glass';
import { Pill } from './premium';
import { T } from './text';

/** Círculo (una respuesta) o casilla (varias), marcado o no. */
function Marca({ on, varias }: { on: boolean; varias: boolean }) {
  const pal = usePalette();
  return (
    <View
      style={{
        width: 22,
        height: 22,
        borderRadius: varias ? 6 : 11,
        borderWidth: 2,
        borderColor: on ? pal.text : pal.line,
        backgroundColor: on ? pal.text : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {on ? varias ? <T size={13} weight="bold" style={{ color: pal.bg }}>✓</T> : <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: pal.bg }} /> : null}
    </View>
  );
}

/** Las preguntas del agente para contestar tocando. `onEnviar` manda el mensaje con las respuestas. */
export function PreguntasCard({ preguntas, onEnviar, enEspera = 0 }: { preguntas: Pregunta[]; onEnviar: (texto: string) => void; enEspera?: number }) {
  const pal = usePalette();
  const [eleccion, setEleccion] = useState<number[][]>(() => eleccionInicial(preguntas));
  const [otras, setOtras] = useState<string[]>(() => preguntas.map(() => ''));
  const [escribiendo, setEscribiendo] = useState<number | null>(null);
  const [enviado, setEnviado] = useState(false);
  const texto = textoRespuestas(preguntas, eleccion, otras);
  return (
    <Glass raised style={{ borderRadius: 20, padding: 14, gap: 12 }}>
      {preguntas.map((p, i) => (
        <View key={i} style={{ gap: 6, paddingTop: i ? 10 : 0, borderTopWidth: i ? 1 : 0, borderColor: pal.line }}>
          <T weight="semibold" size={15}>{p.texto}</T>
          {p.varias ? <T size={11} tone="muted">Puedes elegir varias.</T> : null}
          {p.opciones.map((o, k) => {
            const on = (eleccion[i] ?? []).includes(k);
            const recomendada = p.varias ? p.recomendadas.includes(k) : k === p.recomendada;
            return (
              <Pressable
                key={k}
                disabled={enviado}
                onPress={() => (tapFeedback(), setEleccion((e) => alternar(e, i, k, p.varias)))}
                accessibilityRole={p.varias ? 'checkbox' : 'radio'}
                accessibilityState={{ checked: on, disabled: enviado }}
                accessibilityLabel={`${o}${recomendada ? ', recomendada' : ''}`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}
              >
                <Marca on={on} varias={p.varias} />
                <View style={{ flex: 1 }}>
                  <T size={14}>{o}</T>
                  {recomendada ? <T size={11} weight="semibold" tone="muted">⭐ Recomendada</T> : null}
                </View>
              </Pressable>
            );
          })}
          {escribiendo === i || otras[i] ? (
            <TextInput
              value={otras[i]}
              onChangeText={(t) => setOtras((list) => list.map((x, j) => (j === i ? t : x)))}
              editable={!enviado}
              autoFocus={escribiendo === i}
              placeholder="Escribe tu respuesta"
              placeholderTextColor={pal.muted}
              accessibilityLabel={`Otra respuesta para: ${p.texto}`}
              multiline
              style={{ borderRadius: 12, borderWidth: 1, borderColor: pal.line, color: pal.text, paddingHorizontal: 12, paddingVertical: 8, maxHeight: 120 }}
            />
          ) : enviado ? null : (
            <Pressable onPress={() => setEscribiendo(i)} accessibilityRole="button" accessibilityLabel={`Escribir otra respuesta para: ${p.texto}`} hitSlop={6} style={{ paddingVertical: 4 }}>
              <T size={13} tone="muted">✎ Otra respuesta…</T>
            </Pressable>
          )}
        </View>
      ))}
      {enviado ? (
        <T size={12} tone="muted">✓ Respuestas enviadas</T>
      ) : (
        <Pill
          primary
          label="Enviar respuestas"
          onPress={() => {
            if (!texto) return;
            setEnviado(true);
            onEnviar(texto);
          }}
        />
      )}
      {!enviado && !texto ? <T size={11} tone="muted">Falta elegir en alguna pregunta.</T> : null}
      {!enviado && enEspera > 0 ? <T size={11} tone="muted">{`${enEspera === 1 ? 'Tu mensaje en espera sale' : `Tus ${enEspera} mensajes en espera salen`} después de estas respuestas.`}</T> : null}
    </Glass>
  );
}

/** Botón para abrir la maqueta que dejó el agente en el proyecto. */
export function VistaPreviaCard({ proyecto, archivo }: { proyecto: string; archivo: string }) {
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/vista-previa', params: { path: proyecto, file: archivo } })}
      accessibilityRole="button"
      accessibilityLabel={`Ver la vista previa ${archivo}`}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
    >
      <Glass raised style={{ borderRadius: 18, paddingHorizontal: 14, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <T size={20}>👁</T>
        <View style={{ flex: 1 }}>
          <T weight="semibold">Ver vista previa</T>
          <T size={11} tone="muted" numberOfLines={1}>{archivo}</T>
        </View>
        <T tone="muted">›</T>
      </Glass>
    </Pressable>
  );
}
