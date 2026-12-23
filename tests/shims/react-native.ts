export const Platform = { OS: 'android', select: (o: Record<string, unknown>) => o.android ?? o.default };
export class Linking { static openURL() {} static canOpenURL() { return Promise.resolve(false); } }
export const AppState = { currentState: 'active', addEventListener: () => ({ remove() {} }) };
export const Alert = { alert() {} };
export const Dimensions = { get: () => ({ width: 360, height: 800, scale: 2, fontScale: 1 }) };
export const PixelRatio = { get: () => 2, roundToNearestPixel: (v: number) => v };
export const Appearance = { getColorScheme: () => 'dark', addChangeListener: () => ({ remove() {} }) };
export const NativeModules = {};
export const NativeEventEmitter = class { addListener() { return { remove() {} }; } };
export const View = 'View';
export const Text = 'Text';
export const StyleSheet = { create: (s: unknown) => s, flatten: (s: unknown) => s };
