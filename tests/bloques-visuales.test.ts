// P119 etapa 3 (aprobada en P038): gráfico, diagrama, línea de tiempo, mapa en tarjetas y la respuesta en PDF.
import { readFileSync } from 'node:fs';
import { leerTarjetas, LENGUAJES_RICOS, guiaPresentacion } from '@/lib/bloques-ricos';
import { escala, geometriaDiagrama, geometriaGrafico, leerCoordenadas, leerDiagrama, leerGrafico, leerLineaTiempo, leerNumero, teselasMapa } from '@/lib/bloques-visuales';
import { respuestaHtml, tituloDeRespuesta } from '@/lib/respuesta-pdf';
import { check, done } from './helpers';

// --- números ---
check(leerNumero('1.234,5') === 1234.5 && leerNumero('1,234.5') === 1234.5 && leerNumero('95,5') === 95.5, 'números con miles y decimales');
check(leerNumero('US$ 120') === 120 && leerNumero('45 %') === 45 && leerNumero('1.234') === 1234 && leerNumero('12.5') === 12.5, 'símbolos y punto de miles');
check(leerNumero('-3,2') === -3.2 && leerNumero('nada') === null && leerNumero('1 234') === 1234, 'negativos, sin número y espacio de miles');

// --- gráfico ---
const g = leerGrafico('tipo: barras\ntítulo: Gasto por mes\nunidad: US$\n- Enero: 120\n- Febrero: 95,5\n- Marzo: 1.200');
check(g?.tipo === 'barras' && g.titulo === 'Gasto por mes' && g.unidad === 'US$', 'gráfico: tipo, título y unidad');
check(g?.etiquetas.join() === 'Enero,Febrero,Marzo' && g.series[0]!.valores.join() === '120,95.5,1200', 'gráfico: etiquetas y valores');
const t = leerGrafico('tipo: líneas\n| Mes | 2025 | 2026 |\n|---|---|---|\n| Ene | 10 | 12 |\n| Feb | 11 | 15 |');
check(t?.tipo === 'lineas' && t.series.length === 2 && t.series[1]!.nombre === '2026' && t.series[1]!.valores.join() === '12,15', 'gráfico: tabla con dos series');
check(leerGrafico('- solo: 3') === null && leerGrafico('hola') === null, 'gráfico: con menos de dos valores no se dibuja');
const e = escala(0, 1200);
check(e.desde === 0 && e.hasta >= 1200 && e.marcas.length >= 3 && e.marcas.length <= 6, 'escala redonda');
const geo = geometriaGrafico(g!, 300, 190);
check(geo.barras.length === 3 && geo.barras.every((b) => b.x >= geo.x0 && b.x + b.w <= geo.x1 && b.y >= geo.y0 - 0.01 && b.y + b.h <= geo.y1 + 0.01), 'barras dentro del lienzo');
check(geo.barras[2]!.h > geo.barras[0]!.h, 'la barra mayor es más alta');
const muchos = leerGrafico(Array.from({ length: 20 }, (_, i) => `- d${i}: ${i + 1}`).join('\n'))!;
check(geometriaGrafico(muchos, 280, 190).etiquetas.length < 20, 'con muchas etiquetas se saltan las que no caben');
const neg = geometriaGrafico(leerGrafico('- a: -5\n- b: 10')!, 300, 190);
check(neg.barras.every((b) => b.h > 0), 'valores negativos también se dibujan');

// --- diagrama ---
const d = leerDiagrama('Usuario -> App: abre\nApp -> Servidor: pide datos\nServidor -> Base de datos\nApp → Usuario');
check(d?.nodos.length === 4 && d.aristas.length === 4, 'diagrama de flechas: nodos y aristas');
check(d?.aristas[0]!.etiqueta === 'abre' && d.aristas[2]!.etiqueta === undefined, 'diagrama: etiquetas de las flechas');
check(d!.capas <= 4 && d!.nodos.every((n) => n.capa >= 0 && n.capa < d!.capas), 'diagrama: ciclos sin capas infinitas');
const cadena = leerDiagrama('A -> B -> C');
check(cadena?.aristas.length === 2 && cadena.nodos.find((n) => n.texto === 'C')!.capa === 2, 'cadena en una línea');
const arbol = leerDiagrama('- Proyecto\n  - Frontend\n    - Pantallas\n  - Backend');
check(arbol?.aristas.length === 3 && arbol.nodos.find((n) => n.texto === 'Backend')!.capa === 1, 'árbol con sangría');
const ga = geometriaDiagrama(arbol!, 320);
check(ga.cajas.length === 4 && ga.flechas.every((f) => f.y2 > f.y1), 'árbol: las flechas bajan');
check(ga.cajas.every((b) => b.x >= 0 && b.x + b.w <= ga.ancho + 0.01), 'las cajas caben en el ancho');
check(leerDiagrama('solo un nodo') === null, 'diagrama sin relaciones: no se dibuja');

// --- línea de tiempo ---
const h = leerLineaTiempo('- 1969: Llegada a la Luna\n- 1990 — Nace la web\n  y se difunde');
check(h?.length === 2 && h[1]!.cuando === '1990' && h[1]!.que === 'Nace la web y se difunde', 'línea de tiempo con «:» y «—» y línea que sigue');

// --- mapa ---
check(JSON.stringify(leerCoordenadas('-33.4489, -70.6693')) === '{"lat":-33.4489,"lon":-70.6693}' && leerCoordenadas('99, 10') === null, 'coordenadas válidas');
const tarjeta = leerTarjetas('## Lugar de ejemplo\ncoordenadas: -33.45, -70.66\ndirección: Calle de ejemplo 123')![0]!;
check(tarjeta.coordenadas?.lat === -33.45 && tarjeta.direccion === 'Calle de ejemplo 123', 'tarjeta con coordenadas');
const m = teselasMapa(-33.45, -70.66);
check(m.teselas.length === 4 && m.px >= 128 && m.px <= 384 && m.py >= 128 && m.py <= 384, 'el punto queda lejos del borde de las 4 teselas');
check(m.teselas.every((x) => /^https:\/\/tile\.openstreetmap\.org\/16\/\d+\/\d+\.png$/.test(x.url)), 'teselas de OpenStreetMap');

// --- la app los dibuja y los modelos los conocen ---
check(['grafico', 'diagrama', 'linea-tiempo'].every((l) => LENGUAJES_RICOS.has(l)), 'lenguajes registrados');
check(/```grafico```/.test(guiaPresentacion('adaptativo')) && /```diagrama```/.test(guiaPresentacion('visual')) && !/grafico/.test(guiaPresentacion('sencillo')), 'la guía los pide salvo en «Sencillo»');
const md = readFileSync('src/components/markdown.tsx', 'utf8');
check(/GraficoBloque/.test(md) && /DiagramaBloque/.test(md) && /LineaTiempoBloque/.test(md), 'markdown los dibuja');
check(/MapaTarjeta/.test(readFileSync('src/components/bloques-ricos.tsx', 'utf8')), 'las tarjetas con coordenadas llevan mapa');
check(/© OpenStreetMap/.test(readFileSync('src/components/bloques-visuales.tsx', 'utf8')), 'el mapa cita a OpenStreetMap');

// --- PDF ---
const html = respuestaHtml('# Resumen\nTexto con **negrita** <script>.\n\n```grafico\n- a: 1\n- b: 2\n```\n\n```diagrama\nA -> B\n```\n\n| x | y |\n|---|---|\n| 1 | 2 |', 'Resumen', '30 de diciembre');
check(/<svg/.test(html) && (html.match(/<svg/g) ?? []).length === 2, 'PDF: gráfico y diagrama en SVG');
check(/<strong>negrita<\/strong>/.test(html) && !/<script>/.test(html) && /&lt;script&gt;/.test(html), 'PDF: formato y sin HTML del texto');
check(/<table>/.test(html), 'PDF: tablas');
check(tituloDeRespuesta('## **Hola mundo**\nresto') === 'Hola mundo' && tituloDeRespuesta('') === 'Respuesta', 'título del archivo');
check(/Guardar la respuesta en PDF/.test(readFileSync('src/components/message-actions.tsx', 'utf8')), 'botón PDF bajo cada respuesta');

done();
