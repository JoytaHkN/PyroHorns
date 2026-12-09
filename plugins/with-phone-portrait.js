// Solo las tablets giran (pedido del 2026-12-09). Android lo mide con el lado corto de la ventana: menos de 600 dp es un teléfono
// y queda en vertical. Se vuelve a mirar al cambiar la pantalla (plegables y pantalla dividida).
const { withMainActivity } = require('expo/config-plugins');

const TABLET_FROM_DP = 600;

const CODE = `
  override fun onConfigurationChanged(newConfig: android.content.res.Configuration) {
    super.onConfigurationChanged(newConfig)
    lockPhoneToPortrait(newConfig)
  }

  private fun lockPhoneToPortrait(config: android.content.res.Configuration) {
    requestedOrientation =
      if (config.smallestScreenWidthDp < ${TABLET_FROM_DP}) android.content.pm.ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
      else android.content.pm.ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
  }
`;

function lockPhones(source) {
  if (source.includes('lockPhoneToPortrait')) return source;
  const created = /^([ \t]*)super\.onCreate\(null\);?[ \t]*$/m;
  const end = source.lastIndexOf('}');
  // Si Expo cambia su plantilla, la compilación se detiene aquí en vez de dejar los teléfonos girando sin avisar.
  if (!created.test(source) || end < 0) throw new Error('with-phone-portrait: no reconozco MainActivity.kt');
  const withCode = `${source.slice(0, end)}${CODE}${source.slice(end)}`;
  return withCode.replace(created, '$1super.onCreate(null)\n$1lockPhoneToPortrait(resources.configuration)');
}

module.exports = (config) =>
  withMainActivity(config, (c) => {
    c.modResults.contents = lockPhones(c.modResults.contents);
    return c;
  });
module.exports.lockPhones = lockPhones;
