// P071 (parte 2): resumir un documento (parte pura: rearmar el texto, armar el pedido breve/detallado y limpiar la respuesta).
import { limpiarResumen, promptResumen, RESUMEN_MAX_LETRAS, textoDeChunks } from '@/lib/resumir-doc';
import { check, done } from './helpers';

// Rearma el texto en orden de posición.
const { texto, recortado } = textoDeChunks([
  { pos: 2, text: 'segundo' },
  { pos: 0, text: 'primero' },
  { pos: 1, text: 'medio' },
]);
check(texto === 'primero\nmedio\nsegundo', 'rearma los fragmentos en orden');
check(!recortado, 'no recorta un texto corto');

// Recorta y avisa cuando se pasa del tope.
const grande = textoDeChunks([{ pos: 0, text: 'x'.repeat(RESUMEN_MAX_LETRAS + 500) }]);
check(grande.recortado && grande.texto.length === RESUMEN_MAX_LETRAS, 'recorta al tope y avisa');

// El pedido breve pide las tres partes; el detallado pide por secciones. Ambos, sin inventar y con el texto.
const breve = promptResumen({ nombre: 'Contrato de ejemplo.pdf', texto: 'contenido de ejemplo', detallado: false, recortado: false });
check(breve.includes('En pocas palabras') && breve.includes('Puntos clave') && breve.includes('Ojo'), 'breve: tres partes');
check(breve.includes('no inventes') && breve.includes('contenido de ejemplo') && breve.includes('Contrato de ejemplo.pdf'), 'breve: sin inventar, con el nombre y el texto');
const det = promptResumen({ nombre: 'Manual.epub', texto: 'abc', detallado: true, recortado: true });
check(det.includes('DETALLADO') && det.includes('secciones'), 'detallado: por secciones');
check(det.includes('muy largo'), 'avisa cuando el documento se recortó');

// La limpieza quita una valla de código que envuelva todo.
check(limpiarResumen('```markdown\n## Hola\ntexto\n```') === '## Hola\ntexto', 'quita la valla de código envolvente');
check(limpiarResumen('  ## Hola  ') === '## Hola', 'recorta espacios');
check(limpiarResumen(null) === '', 'null es vacío');

done();
