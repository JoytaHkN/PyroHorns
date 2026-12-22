// Escáner: modos, geometría de las esquinas y búsqueda de palabras. (El procesado de la imagen se valida en scripts/scanner/probar.py.)
import { LOUPE_SIZE, loupeImage, loupePlace, FILTERS, MODES, clampCorners, fit, fromView, modeOf, orderCorners, pdfName, searchPages, toView, validQuad, wholePhoto } from '@/lib/escaner';
import { check, done } from './helpers';

check(MODES.map((m) => m.id).join() === 'documento,identificacion,recibo,pizarra' && modeOf('identificacion').sides === 2 && modeOf('documento').sides === 1 && FILTERS.length === 6, 'modos y filtros');
check(orderCorners([90, 80, 10, 5, 8, 70, 95, 6]).join() === '10,5,95,6,90,80,8,70', 'ordena las esquinas arriba-izq, arriba-der, abajo-der, abajo-izq');
check(clampCorners([-5, 3, 120, 80, 50, 200, 0, 0], 100, 100).join() === '0,3,100,80,50,100,0,0', 'esquinas dentro de la foto');
check(validQuad([10, 10, 90, 12, 88, 90, 12, 88], 100, 100) && !validQuad([10, 10, 90, 90, 90, 10, 10, 90], 100, 100) && !validQuad([10, 10, 12, 10, 12, 12, 10, 12], 100, 100) && !validQuad([1, 2, 3], 100, 100) && !validQuad([10, 10, 10, 10, 10, 10, 10, 10], 100, 100), 'cuadrilátero válido: convexo y con tamaño; cruzado, diminuto o raro no');
const f = fit(1000, 2000, 400, 400);
check(f.scale === 0.2 && f.ox === 100 && f.oy === 0, 'imagen ajustada dentro de la caja');
const v = toView([500, 1000, 0, 0, 0, 0, 0, 0], f);
check(v[0] === 200 && v[1] === 200 && fromView(200, 200, f).join() === '500,1000', 'ida y vuelta entre imagen y pantalla');
check(wholePhoto(100, 200).join() === '3,6,97,6,97,194,3,194', 'toda la foto con margen');

const texts = ['Contrato de arriendo\nFirmado en Santiago', 'Factura N° 123\nTotal $45.000', 'Contrato de servicios, cláusula de seguridad. Contrato.'];
const hits = searchPages(texts, 'CONTRATO');
check(hits.length === 2 && hits[0]!.page === 2 && hits[0]!.count === 2 && hits[1]!.page === 0, 'busca palabras sin tildes ni mayúsculas, la página con más coincidencias primero');
check(searchPages(texts, 'contrato santiago').map((h) => h.page).join() === '0' && searchPages(texts, 'clausula')[0]!.page === 2 && searchPages(texts, '').length === 0 && searchPages(texts, 'zzz').length === 0, 'todas las palabras a la vez; sin tildes');
check(pdfName(new Date(2026, 11, 14, 17, 5)) === 'Escaneo 2026-12-14 17-05.pdf', 'nombre del PDF');
{
  const box = { w: 400, h: 700 };
  const mid = loupePlace(200, 400, box);
  check(mid.top < 400 - 40 && mid.left >= 6 && mid.left + LOUPE_SIZE <= 394, 'la lupa va arriba del dedo y dentro de la caja');
  const top = loupePlace(380, 20, box);
  check(top.top >= 6 && top.left + LOUPE_SIZE <= 394 && top.left < 380 - LOUPE_SIZE / 2, 'pegada al borde de arriba se pasa a un lado');
  const img = loupeImage([100, 50], 1000, 800, 0.4);
  check(Math.abs(img.left + 100 * img.k - LOUPE_SIZE / 2) < 1e-9 && Math.abs(img.top + 50 * img.k - LOUPE_SIZE / 2) < 1e-9, 'la esquina queda en el centro de la lupa');
  check(img.width === 1000 * img.k, 'la foto se amplía por igual');
}
done();
