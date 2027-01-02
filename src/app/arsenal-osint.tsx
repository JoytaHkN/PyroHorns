/**
 * P058 A: el Arsenal OSINT con el estilo de las lecciones: portada tipo radar sobre la cuadrícula, buscador, categorías, rejilla de
 * tarjetas y una ficha por herramienta. «A la terminal» deja el comando escrito en Debian (sin Enter: lo revisa el usuario).
 */
import { linuxState, terminalQueue } from '@pyrohorns/llama/src/terminal';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Linking, Pressable, ScrollView, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { Alert } from '@/components/dialog';
import { PanelCuadricula } from '@/components/panel-cuadricula';
import { Comando } from '@/components/pasos';
import { Pill, SearchBar } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { Sheet } from '@/components/sheet';
import { Spinner } from '@/components/spinner';
import { T } from '@/components/text';
import { ARSENAL_REPO, METODO_TEXTO, categoria, comandoTerminal, conteoCategorias, enTelefono, filtrar, type HerramientaOsint } from '@/lib/arsenal-osint';
import { actualizar, bajarPrimeraVez, listaGuardada, useArsenal } from '@/store/arsenal';
import { useIncoming } from '@/store/incoming';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';

function Ficha({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const pal = usePalette();
  return (
    <Pressable hitSlop={8} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ borderRadius: 999, borderWidth: 1, borderColor: on ? pal.ink : pal.line, backgroundColor: on ? pal.surface2 : 'transparent', paddingHorizontal: 11, paddingVertical: 6 }}>
      <T size={12} weight={on ? 'semibold' : 'regular'} maxFontSizeMultiplier={1.3}>{label}</T>
    </Pressable>
  );
}

/** La portada: un radar con el total y cuántas corren en el teléfono. */
function Portada({ total, telefono }: { total: number; telefono: number }) {
  const pal = usePalette();
  return (
    <PanelCuadricula alto={128}>
      {(ancho) => (
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 14 }}>
          {ancho ? (
            <Svg width={96} height={96}>
              {[44, 30, 16].map((r) => (
                <Circle key={r} cx={48} cy={48} r={r} stroke={pal.ink} strokeOpacity={r === 44 ? 0.9 : 0.35} strokeWidth={1} fill="none" />
              ))}
              <Line x1={48} y1={4} x2={48} y2={92} stroke={pal.line} />
              <Line x1={4} y1={48} x2={92} y2={48} stroke={pal.line} />
              <Path d="M48 48 L48 4 A44 44 0 0 1 86 26 Z" fill={pal.ink} fillOpacity={0.22} />
              {[[66, 30], [30, 62], [70, 66], [38, 26]].map(([x, y], i) => (
                <Circle key={i} cx={x} cy={y} r={2.4} fill={pal.ink} />
              ))}
              <Circle cx={48} cy={48} r={3} fill={pal.ink} />
            </Svg>
          ) : null}
          <View style={{ flex: 1, gap: 3 }}>
            <T size={22} weight="bold" maxFontSizeMultiplier={1.2}>{`${total} herramientas`}</T>
            <T size={12} tone="muted" maxFontSizeMultiplier={1.2}>{`📱 ${telefono} se instalan en el teléfono (Debian)`}</T>
            <T size={11} tone="muted" maxFontSizeMultiplier={1.2}>Investigación en fuentes abiertas y seguridad</T>
          </View>
        </View>
      )}
    </PanelCuadricula>
  );
}

export default function ArsenalOsint() {
  const pal = usePalette();
  const favoritas = useArsenal((s) => s.favoritas);
  const commit = useArsenal((s) => s.commit);
  const fecha = useArsenal((s) => s.fecha);
  const letra = useSettings((s) => s.uiFontScale);
  const [lista, setLista] = useState<HerramientaOsint[] | null | undefined>(() => listaGuardada() ?? undefined);
  const [trabajando, setTrabajando] = useState(false);
  const [texto, setTexto] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const [soloTelefono, setSoloTelefono] = useState(false);
  const [soloFavoritas, setSoloFavoritas] = useState(false);
  const [abierta, setAbierta] = useState<HerramientaOsint | null>(null);

  const primera = () => {
    setTrabajando(true);
    void bajarPrimeraVez()
      .then((r) => setLista(r.lista))
      .catch((e) => {
        setLista(null);
        Alert.alert('No se pudo bajar la lista', e instanceof Error ? e.message : 'Inténtalo otra vez.');
      })
      .finally(() => setTrabajando(false));
  };
  useEffect(() => {
    if (lista === undefined) primera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const alActualizar = () => {
    setTrabajando(true);
    void actualizar()
      .then((r) => {
        if (!r) return Alert.notice('Ya está al día', 'Tienes la última versión de la lista.');
        const antes = lista?.length ?? 0;
        setLista(r.lista);
        Alert.notice('Lista actualizada', `${r.lista.length} herramientas (${r.lista.length - antes >= 0 ? '+' : ''}${r.lista.length - antes}).`);
      })
      .catch((e) => Alert.alert('No se pudo actualizar', e instanceof Error ? e.message : 'Inténtalo otra vez.'))
      .finally(() => setTrabajando(false));
  };

  const cats = useMemo(() => (lista ? conteoCategorias(lista) : []), [lista]);
  const vistas = useMemo(
    () => (lista ? filtrar(lista, { texto, categoria: cat, soloTelefono, favoritas: soloFavoritas ? favoritas : null }) : []),
    [lista, texto, cat, soloTelefono, soloFavoritas, favoritas],
  );
  const telefono = useMemo(() => (lista ? lista.filter(enTelefono).length : 0), [lista]);
  const columnas = letra > 1.25 ? 1 : 2;

  const aLaTerminal = (h: HerramientaOsint) => {
    const cmd = comandoTerminal(h);
    if (!cmd) return;
    if (!linuxState('debian').installed) return Alert.alert('Falta Debian', 'Instala primero Debian desde la Terminal del menú.');
    setAbierta(null);
    // Sin «\r»: el comando queda escrito y el usuario lo revisa y pulsa Enter.
    terminalQueue('debian#osint', cmd);
    router.push({ pathname: '/terminal/[kind]', params: { kind: 'debian', session: 'osint' } });
  };
  const preguntar = (h: HerramientaOsint) => {
    setAbierta(null);
    useIncoming.getState().setDraft(
      `Explícame qué es «${h.name}» (${h.description}), para qué sirve en investigación OSINT o seguridad, cómo se usa paso a paso con un ejemplo y qué cuidados tener.`,
    );
    router.navigate('/chat');
  };

  const cabecera = (
    <View style={{ gap: 10, paddingBottom: 10 }}>
      <Portada total={lista?.length ?? 0} telefono={telefono} />
      <View style={{ flexDirection: 'row' }}><SearchBar value={texto} onChangeText={setTexto} placeholder="Buscar herramienta, tarea o etiqueta" /></View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        <Ficha label="📱 En el teléfono" on={soloTelefono} onPress={() => setSoloTelefono((v) => !v)} />
        <Ficha label={`★ Favoritas${favoritas.length ? ` (${favoritas.length})` : ''}`} on={soloFavoritas} onPress={() => setSoloFavoritas((v) => !v)} />
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        <Ficha label="Todas" on={cat === null} onPress={() => setCat(null)} />
        {cats.map((c) => (
          <Ficha key={c.id} label={`${categoria(c.id).icono} ${categoria(c.id).label} · ${c.n}`} on={cat === c.id} onPress={() => setCat(cat === c.id ? null : c.id)} />
        ))}
      </ScrollView>
      <T size={11} tone="muted">{`${vistas.length} ${vistas.length === 1 ? 'resultado' : 'resultados'}`}</T>
    </View>
  );

  const pie = (
    <View style={{ gap: 6, paddingTop: 14, paddingBottom: 40 }}>
      <T size={11} tone="muted">{`Lista: ${ARSENAL_REPO} (licencia MIT) · versión ${commit ? commit.slice(0, 7) : '—'}${fecha ? ` · ${new Date(fecha).toLocaleDateString('es')}` : ''}. Cada herramienta tiene su propia licencia.`}</T>
      <View style={{ flexDirection: 'row' }}>
        <Pill small label={trabajando ? 'Buscando…' : '↻ Actualizar lista'} disabled={trabajando} onPress={alActualizar} />
      </View>
    </View>
  );

  return (
    <Screen>
      <BackHeader title="Arsenal OSINT" subtitle="Herramientas de investigación en fuentes abiertas" />
      {lista === undefined || (trabajando && !lista) ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 }}>
          <Spinner />
          <T size={13} tone="muted">Bajando la lista (≈ 400 KB) y comprobando su huella…</T>
        </View>
      ) : lista === null ? (
        <View style={{ padding: 16, gap: 10 }}>
          <T size={13}>No se pudo bajar la lista. Revisa la conexión.</T>
          <View style={{ flexDirection: 'row' }}>
            <Pill small primary label="Intentar de nuevo" onPress={primera} />
          </View>
        </View>
      ) : (
        <FlatList
          key={columnas}
          data={vistas}
          numColumns={columnas}
          keyExtractor={(h) => h.id}
          ListHeaderComponent={cabecera}
          ListFooterComponent={pie}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 12 }}
          columnWrapperStyle={columnas > 1 ? { gap: 8 } : undefined}
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          initialNumToRender={16}
          renderItem={({ item: h }) => {
            const c = categoria(h.category);
            const fav = favoritas.includes(h.id);
            return (
              <Pressable
                onPress={() => setAbierta(h)}
                accessibilityRole="button"
                accessibilityLabel={`${h.name}. ${h.description}`}
                style={({ pressed }) => ({ flex: 1, borderRadius: 16, borderWidth: 1, borderColor: pal.line, backgroundColor: pal.surface, padding: 10, gap: 6, opacity: pressed ? 0.7 : 1 })}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: pal.surface2, boxShadow: `0 0 10px ${pal.glow}` }}>
                    <T size={17} maxFontSizeMultiplier={1}>{c.icono}</T>
                  </View>
                  <View style={{ flex: 1 }} />
                  {fav ? <T size={13} style={{ color: pal.ink }}>★</T> : null}
                </View>
                <T size={14} weight="semibold" numberOfLines={2}>{h.name}</T>
                <T size={11} tone="muted" numberOfLines={3}>{h.description}</T>
                <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
                  <View style={{ borderRadius: 6, paddingHorizontal: 5, backgroundColor: pal.surface2 }}>
                    <T size={10} weight="mono" style={{ color: pal.ink }}>{METODO_TEXTO[h.metodo]}</T>
                  </View>
                  {enTelefono(h) ? (
                    <View style={{ borderRadius: 6, paddingHorizontal: 5, backgroundColor: pal.surface2 }}>
                      <T size={10}>📱</T>
                    </View>
                  ) : null}
                </View>
              </Pressable>
            );
          }}
        />
      )}

      <Sheet open={!!abierta} onClose={() => setAbierta(null)}>
        {abierta ? (
          <View style={{ gap: 10, paddingBottom: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: pal.surface2, boxShadow: `0 0 14px ${pal.glow}` }}>
                <T size={22} maxFontSizeMultiplier={1}>{categoria(abierta.category).icono}</T>
              </View>
              <View style={{ flex: 1 }}>
                <T size={17} weight="semibold">{abierta.name}</T>
                <T size={12} tone="muted">{categoria(abierta.category).label}</T>
              </View>
              <Pressable onPress={() => useArsenal.getState().alternarFavorita(abierta.id)} accessibilityRole="button" accessibilityLabel={favoritas.includes(abierta.id) ? 'Quitar de favoritas' : 'Añadir a favoritas'} hitSlop={10}>
                <T size={24} style={{ color: favoritas.includes(abierta.id) ? pal.ink : pal.muted }}>{favoritas.includes(abierta.id) ? '★' : '☆'}</T>
              </Pressable>
            </View>
            <T size={14}>{abierta.description || 'Sin descripción.'}</T>
            {/^(?!.*[áéíóúñ]).*\b(the|and|for|with|tool|search)\b/i.test(abierta.description ?? '') ? <T size={11} tone="muted">Descripción en inglés, tal como la publica su autor.</T> : null}
            <T size={11} tone="muted">Uso responsable: úsala solo con tus propias cuentas y sistemas, o con permiso escrito de su dueño. Respeta las leyes y las reglas de cada sitio.</T>
            {abierta.tags.length ? (
              <View style={{ flexDirection: 'row', gap: 5, flexWrap: 'wrap' }}>
                {abierta.tags.filter((t) => !/^v\d/.test(t)).map((t) => (
                  <View key={t} style={{ borderRadius: 7, paddingHorizontal: 6, paddingVertical: 1, borderWidth: 1, borderColor: pal.line }}>
                    <T size={10} weight="mono">{t}</T>
                  </View>
                ))}
              </View>
            ) : null}
            {comandoTerminal(abierta) ? (
              <View style={{ gap: 6 }}>
                <T size={12} weight="semibold">{`Instalar en el teléfono (${METODO_TEXTO[abierta.metodo]})`}</T>
                <Comando texto={abierta.comando!} etiqueta="A la terminal" onCopiar={() => aLaTerminal(abierta)} />
                <T size={11} tone="muted">Se abre la terminal de Debian con el comando escrito (y lo que haga falta antes, como pip o Go). Revísalo y pulsa Enter.</T>
              </View>
            ) : abierta.comando ? (
              <View style={{ gap: 6 }}>
                <T size={12} weight="semibold">{METODO_TEXTO[abierta.metodo]}</T>
                <Comando texto={abierta.comando} etiqueta="Copiar" onCopiar={() => void Clipboard.setStringAsync(abierta.comando!).then(() => Alert.notice('Copiado', 'Pégalo en la terminal de tu PC.'))} />
              </View>
            ) : (
              <T size={12} tone="muted">Se usa desde su página o necesita pasos propios: ábrela para ver cómo.</T>
            )}
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {abierta.url ? <Pill small label="Abrir su página" onPress={() => void Linking.openURL(abierta.url)} /> : null}
              <Pill small label="💬 Preguntar a PyroHorns" onPress={() => preguntar(abierta)} />
            </View>
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}
