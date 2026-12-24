/**
 * Logo del modelo en la baldosa 3D (P91, decidido por el usuario el 2026-12-04: logos oficiales y, si no hay, la inicial de la
 * marca en su color). Los logos son los avatares de cada organización en Hugging Face; son marcas de sus dueños
 * (ver THIRD_PARTY_NOTICES.md) y solo identifican de quién es cada modelo.
 */
import { Image, Text, View } from 'react-native';
import { useSettings } from '@/store/settings';
import { Tile3D } from './icons';

const LOGOS = {
  liquid: require('../../assets/brand/models/liquid.png'),
  qwen: require('../../assets/brand/models/qwen.png'),
  nvidia: require('../../assets/brand/models/nvidia.png'),
  microsoft: require('../../assets/brand/models/microsoft.png'),
  openbmb: require('../../assets/brand/models/openbmb.png'),
} as const;

type Brand = { logo?: keyof typeof LOGOS; letter: string; color: string };

/** De quién es el modelo, por su id o su nombre (los importados a mano solo traen el nombre del archivo). */
export function brandOf(idOrName: string): Brand {
  const t = idOrName.toLowerCase();
  if (/lfm|liquid/.test(t)) return { logo: 'liquid', letter: 'L', color: '#111111' };
  if (/nemotron|cosmos|nvidia/.test(t)) return { logo: 'nvidia', letter: 'N', color: '#76B900' };
  if (/qwen/.test(t)) return { logo: 'qwen', letter: 'Q', color: '#615CED' };
  if (/phi|microsoft/.test(t)) return { logo: 'microsoft', letter: 'M', color: '#00A4EF' };
  if (/minicpm|openbmb/.test(t)) return { logo: 'openbmb', letter: 'C', color: '#3E7BFA' };
  if (/llama|meta/.test(t)) return { letter: 'M', color: '#0668E1' };
  if (/gemma|google/.test(t)) return { letter: 'G', color: '#4285F4' };
  if (/mistral/.test(t)) return { letter: 'M', color: '#FA520F' };
  if (/deepseek/.test(t)) return { letter: 'D', color: '#4D6BFE' };
  const first = t.replace(/[^a-z]/g, '')[0] ?? '?';
  return { letter: first.toUpperCase(), color: '#8A5CF6' };
}

/** Baldosa 3D con el logo del modelo (o su inicial en el color de la marca), según Perfil → Tema y colores. */
export function ModelTile({ id, size = 36, on }: { id: string; size?: number; on?: boolean }) {
  const b = brandOf(id);
  const style = useSettings((s) => s.modelIcons);
  const inner = size * 0.66;
  return (
    <Tile3D size={size} on={on}>
      {b.logo && style === 'logos' ? (
        // P92: siempre sobre una placa blanca: los logos oscuros (Liquid AI) no se pierden en el tema oscuro.
        <View style={{ width: inner, height: inner, borderRadius: inner * 0.22, backgroundColor: '#ffffff', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
          <Image source={LOGOS[b.logo]} style={{ width: inner * 0.92, height: inner * 0.92 }} accessibilityIgnoresInvertColors />
        </View>
      ) : (
        <View style={{ width: inner, height: inner, borderRadius: inner * 0.22, backgroundColor: b.color, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.45)' }}>
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: inner * 0.55 }} allowFontScaling={false}>
            {b.letter}
          </Text>
        </View>
      )}
    </Tile3D>
  );
}
