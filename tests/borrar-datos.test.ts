import { buildRequest, mailtoUrl, REGIONS, searchPrompt, validEmail } from '@/lib/borrar-datos';
import { check, done } from './helpers';

const base = { name: 'Ana Pérez', email: 'ana@correo.cl', company: 'DatosYa', details: 'https://datosya.example/ana' };
const ue = buildRequest({ ...base, region: 'ue' });
check(ue.subject.includes('Ana Pérez') && ue.body.includes('RGPD') && ue.body.includes('DatosYa') && ue.body.includes('https://datosya.example/ana'), 'plantilla UE con empresa y enlace');
check(buildRequest({ ...base, region: 'california' }).body.includes('1798.105'), 'plantilla de California');
check(buildRequest({ ...base, region: 'chile' }).body.includes('19.628'), 'plantilla de Chile');
check(!buildRequest({ ...base, region: 'general', details: '' }).body.includes('Dónde aparecen'), 'sin detalles no inventa la línea');
check(buildRequest({ ...base, company: '', region: 'general' }).body.includes('su empresa'), 'sin empresa usa un texto neutro');
check(REGIONS.length === 4, 'cuatro regiones');
const url = mailtoUrl('privacidad@datosya.example', ue);
check(url.startsWith('mailto:privacidad%40datosya.example?subject=') && !url.includes('\n') && url.includes('&body='), 'mailto codificado');
check(validEmail('a@b.cl') && !validEmail('a@b') && !validEmail('sin arroba'), 'correo válido');
check(searchPrompt('Ana Pérez', 'Chile').startsWith('investiga') && searchPrompt('Ana', '').endsWith('cada uno.') , 'la pregunta usa «investiga»');
done();
