/**
 * P20 (acceso de cámara, aprobado por el usuario): «tómame una foto», «sácame una foto», «@foto» abren la cámara real del
 * teléfono en vez de generar una imagen (eso es «@dibuja», en imagegen.ts). Puro: solo detecta el pedido.
 */
const VERB = String.raw`(?:toma|t[oó]mame|saca|s[aá]came|usa)`;
const THING = String.raw`(?:una?\s+)?(?:foto|fotograf[ií]a)`;

export function cameraRequest(text: string): boolean {
  const t = text.trim();
  if (/^@foto\b/i.test(t)) return true;
  const polite = String.raw`^[\s¿¡]*(?:(?:oye|por favor|porfa)[,\s]+)?(?:(?:me\s+)?(?:puedes|podr[ií]as)\s+)?`;
  return new RegExp(`${polite}${VERB}\\s+(?:la\\s+c[aá]mara|${THING})`, 'i').test(t);
}
