import { fitPage, FIT_SCRIPT } from '@/lib/artifact-fit';
import { check, done } from './helpers';

const page = fitPage('<html><head><title>x</title></head><body>hola</body></html>');
check(page.includes('width=device-width') && page.indexOf('<style>') < page.indexOf('</head>') && page.includes('<script>'), 'añade ajuste dentro de la página');
check(!fitPage('<meta name="viewport" content="width=500"><p>').includes('device-width'), 'respeta la vista que ya traía');
check(typeof new Function(FIT_SCRIPT) === 'function', 'el guion no tiene errores de sintaxis');

// Con un documento simulado: una fila centrada que se sale por los dos lados debe pasar a varias líneas.
const el = (left: number, right: number, display = 'block', children: unknown[] = []) => ({
  children, style: {} as Record<string, string>, display,
  getBoundingClientRect: () => ({ left, right, top: 0, width: right - left }),
});
const kids = [el(-120, 80), el(90, 290), el(300, 500)];
const row = el(0, 360, 'flex', kids);
const ok = el(0, 360, 'flex', [el(10, 100)]);
const doc = {
  readyState: 'complete', images: [], documentElement: { clientWidth: 360 },
  body: { getElementsByTagName: () => [row, ok, ...kids] },
};
new Function('document', 'window', 'getComputedStyle', FIT_SCRIPT)(doc, { addEventListener() {} }, (e: { display: string }) => ({ display: e.display, flexDirection: 'row' }));
check(row.style.flexWrap === 'wrap' && row.style.justifyContent === 'flex-start' && (kids[0] as { style: Record<string, string> }).style.maxWidth === '100%', 'la fila cortada se acomoda');
check(Object.keys(ok.style).length === 0, 'lo que cabe no se toca');
done();
