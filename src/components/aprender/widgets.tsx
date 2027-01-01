/** Qué simulador corresponde a cada `WidgetId`, con su título. */
import type { ComponentType } from 'react';
import type { WidgetId } from '@/lib/aprender/tipos';
import { BinaryWidget, CaesarWidget, DhWidget, HashWidget, PasswordWidget, RsaWidget } from './widgets-cripto';
import { SimilarityWidget, SubnetWidget, TemperatureWidget, TokensWidget } from './widgets-red-ia';
import { PagingWidget, RaceWidget, ReplacementWidget, SchedulerWidget } from './widgets-so';
import { BucketWidget, CacheWidget, CapacityWidget, PercentilesWidget, RingWidget } from './widgets-sistemas';

export const WIDGETS: Record<WidgetId, { title: string; Component: ComponentType }> = {
  caesar: { title: 'Cifra y rompe un César', Component: CaesarWidget },
  hash: { title: 'Calcula huellas SHA-256', Component: HashWidget },
  dh: { title: 'Diffie-Hellman con tus números', Component: DhWidget },
  rsa: { title: 'Arma tus claves RSA', Component: RsaWidget },
  password: { title: '¿Cuánto aguanta una contraseña?', Component: PasswordWidget },
  binary: { title: 'Bits, decimal y hexadecimal', Component: BinaryWidget },
  scheduler: { title: 'Planifica la CPU', Component: SchedulerWidget },
  paging: { title: 'Traduce una dirección', Component: PagingWidget },
  race: { title: 'Provoca una condición de carrera', Component: RaceWidget },
  subnet: { title: 'Calculadora de subredes', Component: SubnetWidget },
  tokens: { title: 'Corta un texto en tokens', Component: TokensWidget },
  temperature: { title: 'Juega con la temperatura', Component: TemperatureWidget },
  similarity: { title: 'Compara dos textos', Component: SimilarityWidget },
  cache: { title: 'Mide el efecto de una caché', Component: CacheWidget },
  ring: { title: 'Anillo de hash consistente', Component: RingWidget },
  bucket: { title: 'Cubeta de fichas', Component: BucketWidget },
  percentiles: { title: 'Promedio contra percentiles', Component: PercentilesWidget },
  capacity: { title: 'Cálculo a ojo', Component: CapacityWidget },
  replacement: { title: 'Quién sale cuando no cabe todo', Component: ReplacementWidget },
};
