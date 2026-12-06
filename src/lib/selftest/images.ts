/**
 * P85 — Autoprueba de imágenes (pedida por el usuario el 2026-12-06): la MISMA petición a cada modelo de imágenes instalado, uno tras
 * otro (cuando termina el primero empieza el segundo). Anota tiempo y calor y guarda cada imagen y un informe en
 * APK IA/diagnosticos/, para compararlos. La petición va ya en inglés para que todos reciban lo mismo.
 * Todo se escribe con código nativo: `Directory.create()` / `File.copy()` de expo-file-system solo dejan escribir en las carpetas de la
 * app y fallaban en /sdcard con «Missing 'WRITE' permission» (2026-12-06). El PNG se genera ya en su destino (el nativo crea la carpeta).
 */
import { modelById } from '@/data/models';
import { describeDevice, parseDeviceStatus } from '@/lib/bench';
import { getPainter } from '@/lib/engine';
import { stamp } from '@/lib/full-report';
import { availableProfiles } from '@/lib/imagegen';
import { SHARED_MODELS_DIR } from '@/lib/model-files';
import { locateModel } from '@/lib/native';
import { hasAllFilesAccess, readDeviceStatus, writeTextFile } from '@pyrohorns/llama';

export const IMAGE_TEST_PROMPT = 'a cute orange cat astronaut floating in space, digital illustration, detailed, soft light';

export async function runImageTest(onUpdate: (line: string) => void): Promise<string> {
  const painter = getPainter();
  if (!painter) throw new Error('El generador de imágenes no está disponible en este teléfono.');
  if (!hasAllFilesAccess()) throw new Error('Falta «Todo el almacenamiento» para guardar las imágenes en APK IA.');
  const profiles = availableProfiles((id) => !!locateModel(modelById(id).file));
  if (!profiles.length) throw new Error('No hay modelos de imágenes: descarga DreamShaper 8 LCM o SD 1.5 en Modelos.');
  const at = stamp(new Date()).replace(' ', '_').replace(/:/g, '');
  const folder = `${SHARED_MODELS_DIR}/diagnosticos/imagenes-${at}`;
  const report = `${SHARED_MODELS_DIR}/diagnosticos/imagenes-${at}.txt`;
  const lines = [`PyroHorns · autoprueba de imágenes · ${at}`, `Petición: «${IMAGE_TEST_PROMPT}» · 512 px · ${profiles.length} modelo(s), uno tras otro`, ''];
  // Se escribe tras cada modelo: si Android cierra la app a mitad (poca memoria), lo ya medido queda guardado.
  await writeTextFile(report, lines.join('\n'));
  for (const [i, p] of profiles.entries()) {
    const before = describeDevice(parseDeviceStatus(readDeviceStatus()));
    onUpdate(`${i + 1}/${profiles.length} · ${p.label} · empezando`);
    const started = Date.now();
    const name = `${i + 1}-${p.id}.png`;
    const res = await painter.run(IMAGE_TEST_PROMPT, (done, total) => onUpdate(`${i + 1}/${profiles.length} · ${p.label} · paso ${done} de ${total}`), p.id, `${folder}/${name}`);
    const seconds = Math.round((Date.now() - started) / 1000);
    const after = describeDevice(parseDeviceStatus(readDeviceStatus()));
    if ('uri' in res) lines.push(`✓ ${res.label}: ${seconds} s (${(seconds / p.steps).toFixed(1)} s por paso) · imagen ${name}`);
    else lines.push(`✗ ${p.label}: falló a los ${seconds} s · ${res.error}`);
    lines.push(`   antes: ${before}`, `   después: ${after}`, '');
    await writeTextFile(report, lines.join('\n'));
  }
  return report;
}
