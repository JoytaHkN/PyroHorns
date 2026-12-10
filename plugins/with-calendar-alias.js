// «Agenda PyroHorns»: una segunda entrada de la app que hace de calendario. Va APAGADA; la enciende el interruptor de la pantalla
// de calendario (icono propio, órdenes de otras apps). Se declara aquí porque debe ir después de MainActivity en el manifiesto.
const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const action = (name) => ({ $: { 'android:name': name } });
const filter = (actions, categories, data) => ({
  action: actions.map(action),
  category: categories.map(action),
  ...(data ? { data: data.map((d) => ({ $: d })) } : {}),
});

const FILTERS = [
  filter(['android.intent.action.MAIN'], ['android.intent.category.LAUNCHER', 'android.intent.category.APP_CALENDAR']),
  filter(['android.intent.action.VIEW'], ['android.intent.category.DEFAULT', 'android.intent.category.BROWSABLE'], [{ 'android:scheme': 'content', 'android:host': 'com.android.calendar' }]),
  filter(['android.intent.action.VIEW'], ['android.intent.category.DEFAULT'], [{ 'android:mimeType': 'time/epoch' }]),
  filter(
    ['android.intent.action.VIEW', 'android.intent.action.EDIT', 'android.intent.action.INSERT'],
    ['android.intent.category.DEFAULT'],
    [{ 'android:mimeType': 'vnd.android.cursor.item/event' }, { 'android:mimeType': 'vnd.android.cursor.dir/event' }],
  ),
];

const ICON = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
  <background android:drawable="@android:color/black" />
  <foreground>
    <inset android:drawable="@drawable/pyrohorns_calendar" android:inset="28%" />
  </foreground>
</adaptive-icon>
`;

function addAlias(manifest) {
  const application = manifest.manifest.application[0];
  const aliases = (application['activity-alias'] ?? []).filter((a) => a.$['android:name'] !== '.CalendarAlias');
  aliases.push({
    $: {
      'android:name': '.CalendarAlias',
      'android:targetActivity': '.MainActivity',
      'android:label': 'Agenda',
      'android:icon': '@mipmap/pyrohorns_agenda',
      'android:enabled': 'false',
      'android:exported': 'true',
    },
    'intent-filter': FILTERS,
  });
  application['activity-alias'] = aliases;
  return manifest;
}

module.exports = (config) => {
  const withIcon = withDangerousMod(config, [
    'android',
    (c) => {
      const dir = path.join(c.modRequest.platformProjectRoot, 'app/src/main/res/mipmap-anydpi-v26');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'pyrohorns_agenda.xml'), ICON);
      const fallback = path.join(c.modRequest.platformProjectRoot, 'app/src/main/res/mipmap');
      fs.mkdirSync(fallback, { recursive: true });
      // Android anterior al 8: el dibujo sin fondo.
      fs.writeFileSync(
        path.join(fallback, 'pyrohorns_agenda.xml'),
        '<?xml version="1.0" encoding="utf-8"?>\n<inset xmlns:android="http://schemas.android.com/apk/res/android" android:drawable="@drawable/pyrohorns_calendar" android:inset="8%" />\n',
      );
      return c;
    },
  ]);
  return withAndroidManifest(withIcon, (c) => {
    addAlias(c.modResults);
    return c;
  });
};

