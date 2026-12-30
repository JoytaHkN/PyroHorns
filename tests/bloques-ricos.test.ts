// P029: estilos de presentación (tarjetas, comparar, lista para marcar y detalles) y la guía adaptativa. Datos inventados.
import { readFileSync } from 'node:fs';
import {
  avanceLista,
  enlaceComoLlegar,
  enlaceLlamar,
  guiaPresentacion,
  leerComparar,
  leerDetalles,
  leerLista,
  leerTarjetas,
  telefonoMarcable,
} from '@/lib/bloques-ricos';
import { GUIA_TALLER } from '@/lib/bloques-chat';
import { DEFAULT_PREFS } from '@/lib/profile-prefs';
import { systemPrompt } from '@/lib/system-prompt';
import { CLOUD_MODELS, FALLBACK_MODEL_ID } from '@/data/models';
import { check, done } from './helpers';

// Tarjetas
const tarjetas = leerTarjetas(
  [
    '## Farmacia de ejemplo',
    'estado: Abierta hasta las 22:00',
    'dirección: Calle Inventada 123, Ciudad Ejemplo',
    'teléfono: +56 9 1111 2222',
    '**Horario:** 9:00 a 22:00',
    '- Turno de noche',
    '**Botica de prueba**',
    'teléfono: llamar al local',
    'web: https://example.com/botica',
  ].join('\n'),
);
check(tarjetas?.length === 2, 'dos tarjetas, con «##» y con «**…**»');
const a = tarjetas![0]!;
check(a.titulo === 'Farmacia de ejemplo' && a.estado === 'Abierta hasta las 22:00', 'título y estado');
check(a.direccion === 'Calle Inventada 123, Ciudad Ejemplo' && a.telefono === '+56 9 1111 2222', 'dirección y teléfono para los botones');
check(a.campos.length === 1 && a.campos[0]!.clave === 'Horario' && a.campos[0]!.valor === '9:00 a 22:00', 'los demás datos como «clave: valor» (con negritas y dos puntos en el valor)');
check(a.notas[0] === 'Turno de noche', 'notas');
const b = tarjetas![1]!;
check(!b.telefono && b.campos.some((c) => c.valor === 'llamar al local'), 'un teléfono sin dígitos no da botón «Llamar»');
check(b.web === 'https://example.com/botica', 'web con https');
check(leerTarjetas('web: javascript:alert(1)')?.[0]?.web === undefined, 'nada de enlaces que no sean http(s)');
check(telefonoMarcable('(02) 2345 6789') && !telefonoMarcable('123') && !telefonoMarcable('abc 123456'), 'teléfono marcable');
check(enlaceLlamar('+56 9 1111 2222') === 'tel:+56911112222' && enlaceLlamar('2345-6789') === 'tel:23456789', 'enlace de llamada');
check(enlaceComoLlegar('Calle Inventada 123, Ciudad') === 'https://www.google.com/maps/dir/?api=1&destination=Calle%20Inventada%20123%2C%20Ciudad', 'enlace «Cómo llegar»');
check(leerTarjetas('') === null, 'vacío: se ve como código');

// Comparar
const cmp = leerComparar(
  ['| Criterio | Proveedor A | Proveedor B |', '|---|---|---|', '| Precio | Gratis | De pago |', '| Modelos | 20 | 300 |', 'recomendada: Proveedor B', 'conclusión: B tiene más modelos;', 'A sirve para empezar.'].join('\n'),
);
check(cmp?.filas.length === 3 && cmp.filas[0]!.length === 3, 'la tabla sin la línea de separación');
check(cmp?.recomendada === 2, 'la columna recomendada');
check(cmp?.conclusion === 'B tiene más modelos; A sirve para empezar.', 'la conclusión, aunque siga en otra línea');
check(leerComparar('| solo |\n| una |') === null && leerComparar('recomendada: A') === null, 'sin tabla de dos columnas: código');
check(leerComparar('| X | A | B |\n| p | 1 | 2 |\nrecomendada: ninguna')?.recomendada === -1, 'si la recomendada no es una columna, no se destaca ninguna');

// Lista para marcar
const lista = leerLista(['- [x] Instalar Node', '- [ ] Ejecutar las pruebas', '3. [X] Revisar el código', '- Subir los cambios'].join('\n'));
check(lista?.length === 4 && lista[0]!.hecha && !lista[1]!.hecha && lista[2]!.hecha && !lista[3]!.hecha, 'casillas hechas y por hacer, con o sin número');
check(lista?.[1]?.texto === 'Ejecutar las pruebas', 'texto sin la casilla');
check(avanceLista([true, false, true]) === '2 de 3', 'avance');

// Detalles
check(JSON.stringify(leerDetalles('## Más información\nTexto **largo**\n\n- uno')) === JSON.stringify({ titulo: 'Más información', cuerpo: 'Texto **largo**\n\n- uno' }), 'título y contenido');
check(leerDetalles('Solo título') === null, 'sin contenido: código');

// Guía según «Estilo de respuesta»: solo la nube; el teléfono no la recibe (copia ejemplos y tiene poco contexto).
check(DEFAULT_PREFS.presentation === 'adaptativo', 'por defecto, adaptativo (lo recomendado por la guía)');
check(guiaPresentacion('adaptativo').includes('```tarjetas```') && guiaPresentacion('visual').includes('```comparar```'), 'adaptativo y visual explican los bloques');
check(!guiaPresentacion('sencillo').includes('```tarjetas```'), 'sencillo no los pide');
const nube = CLOUD_MODELS[0]!.id;
const local = FALLBACK_MODEL_ID;
check(systemPrompt(nube).includes(guiaPresentacion('adaptativo')), 'la nube recibe la guía adaptativa');
check(systemPrompt(nube, undefined, undefined, 'auto', 'sencillo').includes(guiaPresentacion('sencillo')), 'y la que eligió el usuario');
check(!systemPrompt(local).includes('```tarjetas```'), 'el modelo del teléfono no la recibe');
check(GUIA_TALLER.includes('```comparar```') && GUIA_TALLER.includes('```lista```'), 'el Taller compara y resume lo cambiado con los bloques');

// Se dibujan en todo lo que usa Markdown (chat, Taller, notas, estudio) y el estilo se elige en Preferencias.
const md = readFileSync('src/components/markdown.tsx', 'utf8');
check(md.includes('RICO.test(b.lang) ? <BloqueRico') && md.includes('return <CodeBlock lang={lang} text={text} />;'), 'Markdown dibuja los bloques y, si no se leen, los deja como código');
const prefs = readFileSync('src/app/perfil-preferencias.tsx', 'utf8');
check(prefs.includes('title="Estilo de respuesta"') && prefs.includes("prefs.presentation ?? 'adaptativo'"), 'ajuste en Preferencias');
check(readFileSync('src/lib/engine.ts', 'utf8').includes("settings.prefs.presentation ?? 'adaptativo'"), 'el chat usa lo elegido');
done();
