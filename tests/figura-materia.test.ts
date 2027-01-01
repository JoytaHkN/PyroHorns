// P094: la figura «La mesa de estudio» (docs/figuras/materia) dice solo lo que la app tiene de verdad, y el chat pide figuras con «anatomy».
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { COURSES } from '@/data/aprender';
import { DECKS, MALLA } from '@/data/ciber';
import { MATERIAL } from '@/data/material';
import { GUIA_FIGURAS, GUIA_TALLER } from '@/lib/bloques-chat';
import { FIRST_LEVEL, LAST_LEVEL } from '@/lib/bandit';
import { ARTIFACTS } from '@/lib/estudio';
import { CADENA_FIGURAS, MAX_FUENTE_FIGURA, pedidoFigura, sirveParaFigura } from '@/lib/figura-chat';
import { check, done } from './helpers';

const datos = JSON.parse(readFileSync(join(process.cwd(), 'docs/figuras/materia/datos.json'), 'utf8')) as {
  estudio: { id: string; label: string }[];
  materialAbierto: string[];
  ciber: { bimestres: number[]; asignaturas: number; mazos: Record<string, number> };
  aprender: { id: string; titulo: string; lecciones: number }[];
  bandit: { primero: number; ultimo: number; niveles: number };
  cuadernos: { pestanas: string[] };
};

check(datos.estudio.length === ARTIFACTS.length && datos.estudio.every((a, i) => a.id === ARTIFACTS[i]?.id), 'las herramientas de estudio de la figura son las de la app');
check(datos.materialAbierto.join('|') === MATERIAL.map((m) => m.label).join('|'), 'el material abierto de la figura es el de la app');
check(datos.ciber.bimestres.join() === MALLA.map((b) => b.subjects.length).join() && datos.ciber.asignaturas === MALLA.reduce((n, b) => n + b.subjects.length, 0), 'los bimestres y las asignaturas de la figura son los de la malla');
check(JSON.stringify(datos.ciber.mazos) === JSON.stringify(Object.fromEntries(Object.entries(DECKS).map(([k, v]) => [k, v.length]))), 'los mazos de tarjetas de la figura son los de la app');
check(datos.aprender.length === COURSES.length && datos.aprender.every((c, i) => c.id === COURSES[i]?.id && c.lecciones === COURSES[i]?.lessons.length), 'los cursos y lecciones de la figura son los de la app');
check(datos.bandit.primero === FIRST_LEVEL && datos.bandit.ultimo === LAST_LEVEL && datos.bandit.niveles === LAST_LEVEL - FIRST_LEVEL + 1, 'los niveles de Bandit de la figura son los de la app');
check(datos.cuadernos.pestanas.join() === 'Fuentes,Chat,Notas,Estudio', 'las cuatro pestañas de Cuadernos');
check(datos.estudio.length === 16 && datos.ciber.asignaturas === 49 && datos.bandit.niveles === 34, 'las cifras que dice la figura: 16 herramientas, 49 asignaturas, 34 niveles');

// La figura es una sola página que funciona sin internet.
const html = readFileSync(join(process.cwd(), 'docs/figuras/materia/materia-de-estudio.html'), 'utf8');
check(!/(src|href)=["']https?:/i.test(html) && !/@import|url\(https?:/i.test(html), 'la figura no pide nada a internet');
check(html.includes('data-station="7"') && html.includes('role="slider"'), 'la figura trae sus ocho estaciones y se maneja con el teclado');

// Los chats.
check(GUIA_TALLER.includes(GUIA_FIGURAS) && GUIA_FIGURAS.includes('anatomy') && GUIA_FIGURAS.includes('```vista-previa```'), 'los agentes del Taller reciben la regla de «anatomy» y dejan la figura en un bloque vista-previa');
check(GUIA_FIGURAS.includes('No la hagas para peticiones simples'), 'y no la hacen para peticiones simples');
const p = pedidoFigura('Un switch decide por qué puerto sacar cada trama mirando la MAC de destino. '.repeat(4), '¿Cómo funciona un switch?');
check(p.habilidad === 'anatomy' && p.fuentes?.includes('PREGUNTA DEL USUARIO') && p.fuentes.includes('RESPUESTA'), 'el pedido de figura usa anatomy con la pregunta y la respuesta como material');
check((pedidoFigura('x'.repeat(50000)).fuentes?.length ?? 0) <= MAX_FUENTE_FIGURA, 'una respuesta muy larga se recorta');
check(!sirveParaFigura('Listo.') && sirveParaFigura('palabra '.repeat(30)), 'una respuesta de una línea no ofrece figura');
check(CADENA_FIGURAS === 'Chat', 'el chat general usa su propia cadena de agentes');
done();
