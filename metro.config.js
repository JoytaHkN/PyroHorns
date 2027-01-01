const { getDefaultConfig } = require('expo/metro-config');
const { wrapWithReanimatedMetroConfig } = require('react-native-reanimated/metro-config');
const { withUniwindConfig } = require('uniwind/metro');

const config = getDefaultConfig(__dirname);

// Escritorio (Tauri): en la versión web, expo-file-system no funciona («not supported on web»). Se cambia su capa nativa por una que
// habla con Rust (src/desktop/fs). En Android no se toca.
const path = require('node:path');
const alArchivos = path.join(__dirname, 'src/desktop/fs/modulo-archivos.ts');
const alLegacy = path.join(__dirname, 'src/desktop/fs/modulo-legacy.ts');
const resolverPorDefecto = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && context.originModulePath.includes(`${path.sep}expo-file-system${path.sep}build${path.sep}`)) {
    const enLegacy = context.originModulePath.includes(`${path.sep}build${path.sep}legacy${path.sep}`);
    if (moduleName === './ExponentFileSystem' && enLegacy) return { type: 'sourceFile', filePath: alLegacy };
    if (moduleName === './ExpoFileSystem' && !enLegacy) return { type: 'sourceFile', filePath: alArchivos };
  }
  return (resolverPorDefecto ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = withUniwindConfig(wrapWithReanimatedMetroConfig(config), {
  cssEntryFile: './global.css',
  dtsFile: './src/uniwind-types.d.ts',
});
