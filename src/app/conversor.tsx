import * as Clipboard from 'expo-clipboard';
import { useToast } from 'heroui-native';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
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

  return (
    <Screen keyboard>
      <BackHeader title="Conversor" subtitle="Longitud, masa, divisas, temperatura y más" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {MAGNITUDES.map((m) => (
            <Chip key={m.id} label={`${m.icono} ${m.nombre}`} on={m.id === magId} onPress={() => elegir(m.id)} />
          ))}
        </View>
        <Glass style={{ borderRadius: 18, padding: 12, gap: 8 }}>
          <T size={12} tone="muted">Valor en {nombre(de)}</T>
          <TextInput value={texto} onChangeText={setTexto} keyboardType={mag.tipo === 'numeracion' ? 'default' : 'numbers-and-punctuation'} autoCapitalize="characters" autoCorrect={false} accessibilityLabel="Valor a convertir" style={{ color: pal.text, fontFamily: fonts.ui, fontSize: 24, backgroundColor: pal.surface, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 }} />
          <T size={12} tone="muted">De</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {unidades.map((x) => <Chip key={x.id} label={x.nombre} on={x.id === de} onPress={() => setDe(x.id)} />)}
          </View>
          <T size={12} tone="muted">A</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {unidades.map((x) => <Chip key={x.id} label={x.nombre} on={x.id === a} onPress={() => setA(x.id)} />)}
          </View>
        </Glass>
        <Glass style={{ borderRadius: 18, padding: 14, gap: 6, alignItems: 'center' }}>
          <T size={12} tone="muted">Resultado en {nombre(a)}</T>
          <T weight="bold" size={32} selectable>{resultado || '—'}</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pill small label="⇄ Invertir" onPress={() => { setDe(a); setA(de); if (resultado && mag.tipo !== 'numeracion') setTexto(resultado.replace(/\./g, '')); }} />
            <Pill small label="Copiar" onPress={copiar} />
          </View>
        </Glass>
        {mag.tipo === 'divisas' ? (
          <T size={12} tone="muted">
            {tasas ? `Tasas del ${fechaTasas(tasas)}. ` : ''}{estado} {TASAS_ATRIBUCION}. Son referenciales, no las de tu banco.
          </T>
        ) : mag.nota ? <T size={12} tone="muted">{mag.nota}</T> : null}
      </ScrollView>
    </Screen>
  );
}
