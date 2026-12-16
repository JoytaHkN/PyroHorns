import { parseDiagram } from '@/lib/cuaderno-diagram';
import { check, done } from './helpers';

const flujo = parseDiagram('PASO: Primero se recolecta\nPASO: Después se limpia\nPASO: Por último se analiza');
check(flujo.kind === 'flujo' && flujo.steps.length === 3, 'reconoce el flujo por el prefijo PASO');

const comparacion = parseDiagram('VS: Perros | Gatos\nA: Son leales\nB: Son independientes\nA: Necesitan paseos');
check(comparacion.kind === 'comparacion' && comparacion.a === 'Perros' && comparacion.b === 'Gatos', 'separa los nombres de la comparación');
check(comparacion.kind === 'comparacion' && comparacion.pointsA.length === 2 && comparacion.pointsB.length === 1, 'cuenta los puntos de cada lado por separado');

const piramide = parseDiagram('NIVEL: Visión\nNIVEL: Objetivos\nNIVEL: Tareas diarias');
check(piramide.kind === 'piramide' && piramide.levels.length === 3, 'reconoce la pirámide por el prefijo NIVEL');

const ciclo = parseDiagram('CICLO: Planear\nCICLO: Hacer\nCICLO: Revisar\nCICLO: Actuar');
check(ciclo.kind === 'ciclo' && ciclo.stages.length === 4, 'reconoce el ciclo por el prefijo CICLO (mínimo 3 etapas)');

check(parseDiagram('CICLO: Solo una etapa').kind === 'vacio', 'un ciclo con menos de 3 etapas no se dibuja (señal de error del modelo)');
check(parseDiagram('texto libre sin ningún prefijo').kind === 'vacio', 'sin prefijo reconocido, no inventa un diagrama');

done();
