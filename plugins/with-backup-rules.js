// P84 (decidido por el usuario el 2026-12-04: solo los modelos fuera de la copia).
// expo-secure-store pone sus reglas de copia (`secure_store_backup_rules` y `secure_store_data_extraction_rules`) con
// <include domain="sharedpref">: así Android copiaba SOLO las preferencias, y ni la base cifrada ni su sobre (S8) entraban.
// Este plugin escribe en la app recursos con el mismo nombre (los de la app sustituyen a los de la librería):
// - se copia todo, salvo la clave del almacén seguro (no sirve fuera de este móvil) y los modelos GGUF (`files/models/`,
//   se vuelven a descargar);
// - en la copia en la nube se dejan fuera también los modelos de voz (`files/voice/`, cientos de MB): con ellos se pasaría
//   del límite de 25 MB y Android no haría ninguna copia. En el paso directo a otro teléfono sí van.
// Opción B (elegida por el usuario el 2026-12-11): fuera también Linux (lleva las sesiones de Claude, Codex y GitHub y los
// proyectos del Taller), el material descargado, el OCR, las copias de la base y los avisos del banco por revisar.
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const SECURE = '<exclude domain="sharedpref" path="SecureStore"/>\n    <exclude domain="sharedpref" path="SecureStore.xml"/>';
const MODELS = '<exclude domain="file" path="models/"/>';
const VOICE = '<exclude domain="file" path="voice/"/>';
// P85: imágenes generadas (cientos de KB cada una): con unas 60 se pasaría del límite de 25 MB y no habría ninguna copia.
const IMAGES = '<exclude domain="file" path="imagenes/"/>';

const REST = [
  // sellos/: tus firmas y huellas no viajan en las copias de seguridad.
  ...['linux/', 'material/', 'materia/', 'ocr/', 'sellos/', 'SQLite/copias/'].map((p) => `<exclude domain="file" path="${p}"/>`),
  '<exclude domain="sharedpref" path="pyrohorns-banco.xml"/>',
  // Los avisos programados llevan títulos de notas y textos de Finanzas.
  '<exclude domain="sharedpref" path="pyrohorns-notices.xml"/>',
];

const BACKUP = `<?xml version="1.0" encoding="utf-8"?>
<!-- Android 11 y anteriores (P84) -->
<full-backup-content>
  ${SECURE}
  ${MODELS}
  ${VOICE}
  ${IMAGES}
  ${REST.join('\n  ')}
</full-backup-content>
`;

const EXTRACTION = `<?xml version="1.0" encoding="utf-8"?>
<!-- Android 12 y posteriores (P84) -->
<data-extraction-rules>
  <cloud-backup>
    ${SECURE}
    ${MODELS}
    ${VOICE}
    ${IMAGES}
    ${REST.join('\n    ')}
  </cloud-backup>
  <device-transfer>
    ${SECURE}
    ${MODELS}
    ${REST.join('\n    ')}
  </device-transfer>
</data-extraction-rules>
`;

module.exports = function withBackupRules(config) {
  return withDangerousMod(config, [
    'android',
    async (c) => {
      const dir = path.join(c.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'xml');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'secure_store_backup_rules.xml'), BACKUP);
      fs.writeFileSync(path.join(dir, 'secure_store_data_extraction_rules.xml'), EXTRACTION);
      return c;
    },
  ]);
};
