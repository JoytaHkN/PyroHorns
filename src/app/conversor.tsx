import * as Clipboard from 'expo-clipboard';
import { useToast } from 'heroui-native';
import { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Glass } from '@/components/glass';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { convertir, convertirBase, convertirDivisa, formatearNumero, leerNumero, magnitud, MAGNITUDES, type Unidad } from '@/lib/conversor';
import { actualizarTasas, estaVigente, fechaTasas, tasasGuardadas, TASAS_ATRIBUCION, type TasasGuardadas } from '@/lib/divisas';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';

/** Monedas que se muestran primero (el resto, por orden alfabético). */
const PRIMERAS = ['USD', 'CLP', 'EUR', 'ARS', 'PEN', 'COP', 'MXN', 'BRL', 'GBP', 'JPY'];

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const pal = usePalette();
  return (
    <Pressable hitSlop={8} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: on ? pal.raise : pal.surface, borderWidth: 1, borderColor: on ? pal.ink : 'transparent' }}>
      <T size={13} weight={on ? 'bold' : undefined}>{label}</T>
    </Pressable>
  );
}

/** Conversor de unidades con 19 magnitudes y divisas con tasas guardadas (P075, etapa 1). */
export default function Conversor() {
  const pal = usePalette();
  const { toast } = useToast();
  const [magId, setMagId] = useState('longitud');
  const [de, setDe] = useState('m');
  const [a, setA] = useState('km');
  const [texto, setTexto] = useState('1');
  const [tasas, setTasas] = useState<TasasGuardadas | null>(null);
  const [estado, setEstado] = useState('');
  const mag = magnitud(magId)!;

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const g = await tasasGuardadas();
      if (vivo) setTasas(g);
      if (!estaVigente(g, Date.now())) {
        const n = await actualizarTasas(Date.now());
        if (!vivo) return;
        if (n) setTasas(n);
        else setEstado(g ? 'Sin internet: se usan las tasas guardadas.' : 'Sin internet y sin tasas guardadas: conéctate una vez para bajarlas.');
      }
    })();
    return () => {
      vivo = false;
    };
  }, []);

  const unidades: Unidad[] = useMemo(() => {
    if (mag.tipo !== 'divisas') return mag.unidades;
    const codigos = Object.keys(tasas?.tasas ?? {});
    const orden = [...PRIMERAS.filter((c) => codigos.includes(c)), ...codigos.filter((c) => !PRIMERAS.includes(c)).sort()];
    return orden.map((c) => ({ id: c, nombre: c, factor: 1 }));
  }, [mag, tasas]);

  const elegir = (id: string) => {
    const m = magnitud(id)!;
    setMagId(id);
    setTexto(m.tipo === 'numeracion' ? '255' : '1');
    if (m.tipo === 'divisas') {
      setDe('USD');
      setA('CLP');
    } else {
      setDe(m.unidades[0]!.id);
      setA(m.unidades[1]?.id ?? m.unidades[0]!.id);
    }
  };

  let resultado = '';
  if (mag.tipo === 'numeracion') {
    resultado = convertirBase(texto, Number(de), Number(a));
  } else {
    const v = leerNumero(texto);
    if (Number.isFinite(v)) {
      const r = mag.tipo === 'divisas' ? (tasas ? convertirDivisa(tasas.tasas, v, de, a) : NaN) : convertir(mag, v, de, a);
      resultado = Number.isFinite(r) ? formatearNumero(r) : '';
    }
  }
  const nombre = (id: string) => unidades.find((x) => x.id === id)?.nombre ?? id;
  const copiar = () => {
    if (!resultado) return;
    void Clipboard.setStringAsync(resultado).then(() => toast.show('Copiado'), () => toast.show('No se pudo copiar'));
  };

  const [eligiendo, setEligiendo] = useState<'de' | 'a' | null>(null);
  /** Lo mismo en las demás unidades (no aplica a las bases numéricas; en divisas, solo las primeras). */
  const equivale = mag.tipo === 'numeracion' ? [] : unidades.filter((x) => x.id !== de && (mag.tipo !== 'divisas' || PRIMERAS.includes(x.id))).slice(0, 12).map((x) => {
    const v = leerNumero(texto);
    const r = Number.isFinite(v) ? (mag.tipo === 'divisas' ? (tasas ? convertirDivisa(tasas.tasas, v, de, x.id) : NaN) : convertir(mag, v, de, x.id)) : NaN;
    return { id: x.id, nombre: x.nombre, valor: Number.isFinite(r) ? formatearNumero(r) : '—' };
  });
  const invertir = () => { setDe(a); setA(de); if (resultado && mag.tipo !== 'numeracion') setTexto(resultado.replace(/\./g, '')); };

  return (
    <Screen keyboard>
      <BackHeader title="Conversor" subtitle={`${MAGNITUDES.length} magnitudes · divisas con tasas guardadas`} />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ gap: 6, paddingRight: 8 }}>
          {MAGNITUDES.map((m) => (
            <Chip key={m.id} label={`${m.icono} ${m.nombre}`} on={m.id === magId} onPress={() => { elegir(m.id); setEligiendo(null); }} />
          ))}
        </ScrollView>
        {/* P097: manda el resultado, grande; las unidades se cambian desde sus fichas. */}
        <Glass raised fire style={{ borderRadius: 26, padding: 18, gap: 8 }}>
          <T size={11} weight="bold" tone="muted" style={{ letterSpacing: 1.4 }}>{mag.nombre.toUpperCase()}</T>
          <T size={12} tone="muted">{`${texto || '0'} ${nombre(de)} =`}</T>
          <T weight="bold" size={34} selectable maxScale={1.2}>{resultado || '—'}</T>
          <T size={14} tone="muted">{nombre(a)}</T>
          {!resultado && texto.trim() ? <T size={12} tone="muted">Con este valor no hay resultado (por ejemplo, un consumo de 0 no se puede convertir).</T> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <Pill small label={`${nombre(de)} ▾`} onPress={() => setEligiendo(eligiendo === 'de' ? null : 'de')} />
            <Pill small label="⇄" onPress={invertir} />
            <Pill small label={`${nombre(a)} ▾`} onPress={() => setEligiendo(eligiendo === 'a' ? null : 'a')} />
            <Pill small label="Copiar" onPress={copiar} />
          </View>
        </Glass>
        {eligiendo ? (
          <Glass style={{ borderRadius: 18, padding: 12, gap: 8 }}>
            <T size={12} tone="muted">{eligiendo === 'de' ? 'Convertir de' : 'Convertir a'}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {unidades.map((x) => <Chip key={x.id} label={x.nombre} on={x.id === (eligiendo === 'de' ? de : a)} onPress={() => { (eligiendo === 'de' ? setDe : setA)(x.id); setEligiendo(null); }} />)}
            </View>
          </Glass>
        ) : null}
        <TextInput value={texto} onChangeText={setTexto} keyboardType={mag.tipo === 'numeracion' ? 'default' : Platform.OS === 'android' ? 'decimal-pad' : 'numbers-and-punctuation'} autoCapitalize="characters" autoCorrect={false} accessibilityLabel="Valor a convertir" style={{ color: pal.text, fontFamily: fonts.ui, fontSize: 24, backgroundColor: pal.surface, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 12 }} />
        {equivale.length ? (
          <View style={{ gap: 6 }}>
            <T size={11} weight="bold" tone="muted" style={{ letterSpacing: 1.4 }}>TAMBIÉN EQUIVALE A</T>
            <Glass style={{ borderRadius: 18, paddingHorizontal: 14 }}>
              {equivale.map((x, i) => (
                <Pressable key={x.id} onPress={() => setA(x.id)} accessibilityRole="button" accessibilityLabel={`${x.nombre}: ${x.valor}. Tocar para convertir a esta unidad`} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, borderTopWidth: i ? 1 : 0, borderColor: pal.line }}>
                  <T size={13} style={{ flex: 1 }} maxScale={1.3}>{x.nombre}</T>
                  <T size={13} weight="bold" maxScale={1.3}>{x.valor}</T>
                </Pressable>
              ))}
            </Glass>
          </View>
        ) : null}
        {mag.tipo === 'divisas' ? (
          <T size={12} tone="muted">
            {tasas ? `Tasas del ${fechaTasas(tasas)}. ` : ''}{estado} {TASAS_ATRIBUCION}. Son referenciales, no las de tu banco.
          </T>
        ) : mag.nota ? <T size={12} tone="muted">{mag.nota}</T> : null}
      </ScrollView>
    </Screen>
  );
}
