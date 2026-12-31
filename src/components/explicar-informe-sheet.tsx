/**
 * P071 (parte 2): la hoja de «Explicar el informe» en Diagnóstico. El agente lee el informe generado y lo explica en tres apartados
 * («En pocas palabras», «Posibles problemas», «Qué puedes hacer»); el resultado se puede copiar, guardar como nota o en PDF.
 * Si el informe lleva textos del usuario y lo va a leer Claude, pide confirmación antes de enviarlo (decisión del 2026-12-31).
 */
import { useToast } from 'heroui-native';
import { useEffect, useRef, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import { ScrollView, View } from 'react-native';
import { Markdown } from '@/components/markdown';
import { Pill } from '@/components/premium';
import { Sheet } from '@/components/sheet';
import { T } from '@/components/text';
import { explicarInforme, type Explicacion } from '@/lib/explicar-informe-run';
import { exportArtifactPdf } from '@/lib/cuaderno-pdf';
import { respuestaHtml } from '@/lib/respuesta-pdf';
import { errorSummary } from '@/lib/log';
import { uid, useChat } from '@/store/chat';
import { Alert } from '@/components/dialog';

const TITULO = 'Explicación del informe';

type Estado = { fase: 'trabajando'; agente: string } | { fase: 'error'; texto: string } | { fase: 'lista'; explicacion: Explicacion };

export function ExplicarInformeSheet({ informe, onClose }: { informe: string | null; onClose: () => void }) {
  const { toast } = useToast();
  const [estado, setEstado] = useState<Estado>({ fase: 'trabajando', agente: '' });
  const ctrl = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!informe) return;
    const c = new AbortController();
    ctrl.current = c;
    setEstado({ fase: 'trabajando', agente: '' });
    explicarInforme(informe, {
      signal: c.signal,
      onTurno: (agente) => setEstado({ fase: 'trabajando', agente }),
      // Decisión 3: el informe lleva los textos del usuario y va a Claude (sale a internet): se envía solo si confirma.
      pedirConfirmacionClaude: () =>
        new Promise<boolean>((resolve) => {
          Alert.alert(
            'El informe lleva tus textos',
            'Para explicarlo se enviaría a Claude por internet. Como «Incluir textos» está activado, incluye lo que dictaste, tus mensajes y las respuestas. ¿Enviarlo igual?',
            [
              { text: 'No enviar', style: 'cancel', onPress: () => resolve(false) },
              { text: 'Enviar a Claude', onPress: () => resolve(true) },
            ],
            { cancelable: false },
          );
        }),
    })
      .then((explicacion) => c.signal.aborted || setEstado({ fase: 'lista', explicacion }))
      .catch((e: unknown) => c.signal.aborted || setEstado({ fase: 'error', texto: e instanceof Error ? e.message : errorSummary(e) }));
    return () => c.abort();
  }, [informe]);

  const fail = (e: unknown) => toast.show({ variant: 'danger', label: 'No se pudo', description: e instanceof Error ? e.message : errorSummary(e) });
  const cancelar = () => {
    ctrl.current?.abort();
    ctrl.current = null;
    onClose();
  };

  return (
    <Sheet open={!!informe} onClose={onClose}>
      {informe ? (
        <View style={{ gap: 10 }}>
          <T weight="semibold" size={16}>✨ {TITULO}</T>
          {estado.fase === 'trabajando' ? (
            <>
              <T tone="muted">{estado.agente ? `Explicando el informe con ${estado.agente}…` : 'Preparando…'}</T>
              <T size={12} tone="muted">Puede tardar un par de minutos. Sigue en segundo plano: el aviso de trabajo te trae de vuelta.</T>
              <Pill label="Cancelar" onPress={cancelar} />
            </>
          ) : estado.fase === 'error' ? (
            <>
              <T tone="muted">{estado.texto}</T>
              <Pill label="Cerrar" onPress={onClose} />
            </>
          ) : (
            <>
              <T size={12} tone="muted">
                {`Lo explicó ${estado.explicacion.agente}.`}
                {estado.explicacion.recortado > 0 ? ` El informe era muy largo: se omitieron unas ${Math.max(1, Math.round(estado.explicacion.recortado / 1000))} mil letras de los registros para que cupiera en el modelo.` : ''}
              </T>
              <ScrollView style={{ maxHeight: 340 }}>
                <Markdown text={estado.explicacion.markdown} selectable />
              </ScrollView>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Pill label="Copiar" onPress={() => void Clipboard.setStringAsync(estado.explicacion.markdown).then(() => toast.show({ label: 'Copiado' }))} />
                <Pill
                  label="Guardar como nota"
                  onPress={() => {
                    if (estado.fase !== 'lista') return;
                    useChat.getState().saveItem({ id: uid(), kind: 'note', text: estado.explicacion.markdown, title: TITULO, createdAt: Date.now() });
                    toast.show({ label: 'Guardado como nota' });
                    onClose();
                  }}
                />
                <Pill
                  label="Guardar en PDF"
                  onPress={() => {
                    if (estado.fase !== 'lista') return;
                    void exportArtifactPdf(respuestaHtml(estado.explicacion.markdown, TITULO, new Date().toLocaleDateString('es-CL')), TITULO)
                      .then((f) => toast.show({ label: `Guardado: ${f}` }))
                      .catch(fail);
                  }}
                />
              </View>
            </>
          )}
        </View>
      ) : null}
    </Sheet>
  );
}
