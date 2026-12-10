/**
 * heroui-native lee `Platform.constants.reactNativeVersion` al cargarse; en web (y en el escritorio) `constants` no existe y la app
 * se quedaba en blanco. Tiene que importarse antes que nada.
 */
import { Platform } from 'react-native';

const platform = Platform as unknown as { constants?: object };
platform.constants ??= {};
