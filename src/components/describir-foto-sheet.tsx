/**
 * P071 (parte 2): la hoja de «Describir la foto», compartida por Ubicar foto y Fotos pro. Describe la imagen con el modelo de visión
 * del reparto (o Claude) y muestra el resultado con Copiar / Guardar como nota / Guardar en PDF. El catastro se apunta en `conEstudio`.
 */
import { useToast } from 'heroui-native';
import { useEffect, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import { Image, ScrollView, View } from 'react-native';
import { Markdown } from '@/components/markdown';
import { Pill } from '@/components/premium';
import { Sheet } from '@/components/sheet';
import { T } from '@/components/text';
import { describirFoto } from '@/lib/describir-foto-run';
import { exportArtifactPdf } from '@/lib/cuaderno-pdf';
import { respuestaHtml } from '@/lib/respuesta-pdf';
import { errorSummary } from '@/lib/log';
import { uid, useChat } from '@/store/chat';

export function DescribirFotoSheet({ uri, onClose }: { uri: string | null; onClose: () => void }) {
  const { toast } = useToast();
  const [estado, setEstado] = useState<{ loading: boolean; markdown: string; error: string }>({ loading: false, markdown: '', error: '' });

  useEffect(() => {
    if (!uri) return;
    let vivo = true;
    setEstado({ loading: true, markdown: '', error: '' });
    describirFoto(uri)
      .then((markdown) => vivo && setEstado({ loading: false, markdown, error: '' }))
      .catch((e: unknown) => vivo && setEstado({ loading: false, markdown: '', error: e instanceof Error ? e.message : errorSummary(e) }));
    return () => {
      vivo = false;
    };
  }, [uri]);

  const fail = (e: unknown) => toast.show({ variant: 'danger', label: 'No se pudo', description: e instanceof Error ? e.message : errorSummary(e) });

  return (
    <Sheet open={!!uri} onClose={onClose}>
      {uri ? (
        <View style={{ gap: 10 }}>
          <T weight="semibold" size={16}>Descripción de la foto</T>
          <Image source={{ uri }} style={{ width: '100%', height: 140, borderRadius: 12 }} resizeMode="cover" />
          {estado.loading ? (
            <T tone="muted">Describiendo con IA… (la foto se lee en el teléfono, no sale a internet)</T>
          ) : estado.error ? (
            <T tone="muted">{estado.error}</T>
          ) : (
            <>
              <ScrollView style={{ maxHeight: 320 }}>
                <Markdown text={estado.markdown} selectable />
              </ScrollView>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Pill label="Copiar" onPress={() => void Clipboard.setStringAsync(estado.markdown).then(() => toast.show({ label: 'Copiado' }))} />
                <Pill
                  label="Guardar como nota"
                  onPress={() => {
                    useChat.getState().saveItem({ id: uid(), kind: 'note', text: estado.markdown, title: 'Descripción de una foto', createdAt: Date.now() });
                    toast.show({ label: 'Guardado como nota' });
                    onClose();
                  }}
                />
                <Pill
                  label="Guardar en PDF"
                  onPress={() =>
                    void exportArtifactPdf(respuestaHtml(estado.markdown, 'Descripción de una foto', new Date().toLocaleDateString('es-CL')), 'Descripción de una foto')
                      .then((f) => toast.show({ label: `Guardado: ${f}` }))
                      .catch(fail)
                  }
                />
              </View>
            </>
          )}
        </View>
      ) : null}
    </Sheet>
  );
}
