/**
 * Hoja «Crear PDF» (P041): una o varias conversaciones del chat general en un solo PDF, como «Apunte didáctico (con IA)» o «Tal cual».
 * Con una sola conversación se pueden elegir los mensajes. Lo armado vive en `lib/apunte-pdf.ts`; aquí, la hoja, el progreso y cancelar.
 */
import { locateModel } from '@/lib/native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { contextTokens, modelById } from '@/data/models';
import { capitulosApunte, capituloTalCual, Cancelado, documentoPdfHtml, fechaLarga, mensajesUtiles, nombreSugerido, type Capitulo, type ChatPdf, type FormaPdf } from '@/lib/apunte-pdf';
import { exportArtifactPdf } from '@/lib/cuaderno-pdf';
import { currentAgent, longAnswer } from '@/lib/engine';
import { errorSummary } from '@/lib/log';
import { useChat } from '@/store/chat';
import { useSettings } from '@/store/settings';
import { usePalette, useTheme } from '@/theme/use-palette';
import { Alert } from './dialog';
import { useGlass } from './glass';
import { GlassInput, Pill } from './premium';
import { Spinner } from './spinner';
import { T } from './text';

/** El modelo que escribe el apunte: el elegido para el chat (con el modelo por especialidad del modo, P038). */
function modeloDelApunte() {
  const model = modelById(currentAgent().modelId);
  const ctx = contextTokens(model, false, useSettings.getState().shortContext);
  // Pollinations sin clave no acepta más de unos 4000 tokens (`smo/catalog.ts`).
  return { model, ctx: model.cloud?.provider === 'pollinations' ? Math.min(ctx, 4000) : ctx, donde: model.cloud ? 'en la nube' : model.localAgent ? 'agente' : 'en el teléfono' };
}

function Opcion({ on, titulo, detalle, etiqueta, onPress }: { on: boolean; titulo: string; detalle: string; etiqueta?: string; onPress: () => void }) {
  const pal = usePalette();
  const accent = useTheme().colors[1];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={`${titulo}. ${detalle}`}
      style={{ flexDirection: 'row', gap: 10, padding: 12, borderRadius: 14, borderWidth: 1.5, borderColor: on ? accent : pal.line, backgroundColor: on ? pal.surface2 : pal.surface }}
    >
      <T size={16}>{on ? '◉' : '○'}</T>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <T weight="semibold">{titulo}</T>
          {etiqueta ? <T size={11} weight="semibold" style={{ color: accent }}>{etiqueta}</T> : null}
        </View>
        <T size={12} tone="muted">{detalle}</T>
      </View>
    </Pressable>
  );
}

export function PdfChats({ ids, open, onClose, onDone }: { ids: readonly string[]; open: boolean; onClose: () => void; onDone?: () => void }) {
  const pal = usePalette();
  const look = useGlass();
  const insets = useSafeAreaInsets();
  const conversations = useChat((s) => s.conversations);
  // En orden de cuándo empezaron: un apunte se lee mejor de lo primero a lo último.
  const clave = ids.join('\n');
  const convs = useMemo(() => {
    const elegidas = new Set(clave.split('\n'));
    return conversations.filter((c) => elegidas.has(c.id)).sort((a, b) => a.createdAt - b.createdAt);
  }, [conversations, clave]);
  const titulos = convs.map((c) => c.title).join('\n');
  const [forma, setForma] = useState<FormaPdf>('apunte');
  const [nombre, setNombre] = useState('');
  const [tocado, setTocado] = useState(false);
  const [elegir, setElegir] = useState(false);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [progreso, setProgreso] = useState<string | null>(null);
  const corte = useRef<AbortController | null>(null);
  const unico = convs.length === 1 ? convs[0]! : null;
  const utiles = useMemo(() => (unico ? mensajesUtiles(unico.messages) : []), [unico]);
  const modelo = useMemo(() => (open ? modeloDelApunte() : null), [open]);

  // Al abrir: todo marcado, la forma recomendada y un nombre propuesto.
  useEffect(() => {
    if (!open) return;
    // P116: si el modelo que escribiría el apunte es del teléfono y no está descargado, se parte de «Tal cual» y se avisa.
    const m = modeloDelApunte().model;
    setForma(!m.cloud && !m.localAgent && !locateModel(m.file) ? 'tal-cual' : 'apunte');
    setElegir(false);
    setTocado(false);
    setProgreso(null);
    setMarcados(new Set(utiles.map((m) => m.id)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => {
    if (open && !tocado) setNombre(nombreSugerido(titulos.split('\n'), forma, Date.now()));
  }, [open, tocado, forma, titulos]);

  const cerrar = () => {
    corte.current?.abort();
    onClose();
  };

  const crear = async () => {
    const titulo = nombre.trim() || nombreSugerido(convs.map((c) => c.title), forma, Date.now());
    const chats: ChatPdf[] = convs.map((c) => ({ titulo: c.title, fecha: c.createdAt, mensajes: unico && elegir ? c.messages.filter((m) => marcados.has(m.id)) : c.messages }));
    const control = new AbortController();
    corte.current = control;
    setProgreso('Preparando…');
    try {
      let capitulos: Capitulo[];
      if (forma === 'tal-cual') capitulos = chats.map((c) => capituloTalCual(c));
      else {
        const { model, ctx } = modeloDelApunte();
        capitulos = await capitulosApunte(chats, {
          // Lo decide la persona al elegir «con IA»: el modelo del chat escribe, sea del teléfono, del PC o de la nube.
          escribir: (prompt, max) => longAnswer(prompt, { maxChars: max, modelId: model.id, allowCloud: true, signal: control.signal }),
          contexto: ctx,
          signal: control.signal,
          progreso: setProgreso,
        });
      }
      setProgreso('Armando el PDF…');
      const html = documentoPdfHtml({ titulo, fecha: fechaLarga(Date.now()), forma, capitulos });
      setProgreso('Elige dónde guardarlo…');
      const archivo = await exportArtifactPdf(html, titulo);
      const caidos = forma === 'apunte' ? capitulos.filter((c) => c.forma === 'tal-cual').length : 0;
      setProgreso(null);
      Alert.notice('PDF guardado', caidos ? `${archivo} · ${caidos} ${caidos === 1 ? 'capítulo salió' : 'capítulos salieron'} tal cual` : archivo);
      onDone?.();
      onClose();
    } catch (e) {
      setProgreso(null);
      if (e instanceof Cancelado || control.signal.aborted) Alert.notice('Cancelado');
      else Alert.alert('No se guardó el PDF', errorSummary(e));
    } finally {
      corte.current = null;
    }
  };

  const ocupado = progreso !== null;
  const vacio = unico && elegir ? marcados.size === 0 : convs.every((c) => mensajesUtiles(c.messages).length === 0);
  const todos = marcados.size === utiles.length;

  return (
    <Modal visible={open} transparent animationType="slide" statusBarTranslucent onRequestClose={cerrar}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.55)' }} onPress={ocupado ? undefined : cerrar} accessibilityLabel="Cerrar" />
        <View style={{ maxHeight: '90%', backgroundColor: look.base, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderTopWidth: 1, borderColor: look.border, paddingTop: 10, paddingHorizontal: 16, paddingBottom: insets.bottom + 12 }}>
          <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: look.border, marginBottom: 10 }} />
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12, paddingBottom: 6 }}>
            <View style={{ gap: 2 }}>
              <T size={20} weight="bold">Crear PDF</T>
              <T size={13} tone="muted">{unico ? `«${unico.title}»` : `${convs.length} conversaciones, un capítulo cada una, con índice`}</T>
            </View>

            {unico && utiles.length > 1 ? (
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {[false, true].map((v) => (
                    <Pressable hitSlop={8} key={String(v)} onPress={() => setElegir(v)} disabled={ocupado} accessibilityRole="radio" accessibilityState={{ checked: elegir === v }} style={{ paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: elegir === v ? pal.ink : pal.line, backgroundColor: elegir === v ? pal.surface2 : 'transparent' }}>
                      <T size={13} weight={elegir === v ? 'semibold' : 'regular'}>{v ? 'Elegir mensajes' : 'Toda la conversación'}</T>
                    </Pressable>
                  ))}
                </View>
                {elegir ? (
                  <View style={{ gap: 4 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <T size={12} tone="muted" style={{ flex: 1 }}>{`${marcados.size} de ${utiles.length} mensajes`}</T>
                      <Pressable onPress={() => setMarcados(todos ? new Set() : new Set(utiles.map((m) => m.id)))} accessibilityRole="button" hitSlop={8}>
                        <T size={13} weight="semibold" style={{ color: pal.ink }}>{todos ? 'Ninguno' : 'Todos'}</T>
                      </Pressable>
                    </View>
                    <ScrollView nestedScrollEnabled style={{ maxHeight: 260, borderRadius: 12, borderWidth: 1, borderColor: pal.line }}>
                      {utiles.map((m) => {
                        const on = marcados.has(m.id);
                        return (
                          <Pressable
                            key={m.id}
                            disabled={ocupado}
                            onPress={() =>
                              setMarcados((s) => {
                                const n = new Set(s);
                                if (on) n.delete(m.id);
                                else n.add(m.id);
                                return n;
                              })
                            }
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: on }}
                            style={({ pressed }) => ({ flexDirection: 'row', gap: 8, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: pressed ? pal.surface2 : 'transparent' })}
                          >
                            <T size={15}>{on ? '☑' : '☐'}</T>
                            <T size={12} weight="semibold" style={{ width: 22 }}>{m.role === 'user' ? 'Tú' : 'IA'}</T>
                            <T size={13} numberOfLines={2} style={{ flex: 1 }}>{m.content.trim().replace(/\s+/g, ' ')}</T>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  </View>
                ) : null}
              </View>
            ) : null}

            <View style={{ gap: 8 }}>
              <Opcion
                on={forma === 'apunte'}
                titulo="📘 Apunte didáctico (con IA)"
                etiqueta="Recomendada"
                detalle={`Resumen arriba, conceptos clave, pasos, diagramas o tablas donde ayuden, «Ojo», qué hacer ahora y preguntas de repaso. Sin inventar nada que no esté en el chat. Lo escribe ${modelo ? `${modelo.model.name} (${modelo.donde})` : 'el modelo del chat'}; tarda más.${modelo && !modelo.model.cloud && !modelo.model.localAgent && !locateModel(modelo.model.file) ? ' Ese modelo aún no está descargado: bájalo en Modelos o elige «Tal cual».' : ''}`}
                onPress={() => !ocupado && setForma('apunte')}
              />
              <Opcion on={forma === 'tal-cual'} titulo="📄 Tal cual" detalle="Rápido, sin IA: portada, índice, tus preguntas destacadas y las respuestas con sus tablas, tarjetas y gráficos." onPress={() => !ocupado && setForma('tal-cual')} />
            </View>

            <GlassInput
              label="Nombre del archivo"
              value={nombre}
              editable={!ocupado}
              onChangeText={(t) => {
                setTocado(true);
                setNombre(t);
              }}
              accessibilityLabel="Nombre del archivo"
              placeholder="Nombre del PDF"
            />

            {ocupado ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 }} accessibilityLiveRegion="polite">
                <Spinner />
                <T size={13} style={{ flex: 1 }}>{progreso}</T>
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'flex-end' }}>
              <Pill label="Cancelar" onPress={cerrar} />
              {ocupado ? null : <Pill primary icon="down" label="Crear PDF" disabled={!!vacio} onPress={() => void crear()} />}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
