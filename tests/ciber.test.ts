import { DECKS, MALLA, MODULES, RESOURCES, YEARS } from '@/data/ciber';
import { check, done } from './helpers';

check(MALLA.length === 20 && MALLA.every((b, i) => b.n === i + 1 && b.subjects.length >= 2), '20 bimestres, cada uno con sus asignaturas');
const all = MALLA.flatMap((b) => b.subjects);
check(new Set(all.map((s) => s.id)).size === all.length, 'identificadores únicos');
check(MALLA[4]!.subjects.map((s) => s.name).join('|') === 'Conmutación de Redes|Tecnología de la Información|Inglés Básico II', 'el bimestre 5 es el del usuario');
check(all.filter((s) => s.exam).map((s) => s.name).join(',') === 'Conmutación de Redes,Seguridad de Redes,Seguridad en Base de Datos,Virtualización de Sistemas Operativos,Taller de Ciberseguridad,Seguridad en Cloud,Programación Segura,Análisis Forense y Pentesting,Ethical Hacking', 'los 9 exámenes supervisados de la malla');
check(all.every((s) => s.topics.length >= 3 && (!s.module || MODULES[s.module]) && (s.links ?? []).every((k) => RESOURCES[k])), 'temas, módulos y enlaces válidos');
check(YEARS[0]!.from === 1 && YEARS[3]!.to === 20 && Object.keys(DECKS).every((k) => all.some((s) => s.id === k) && DECKS[k]!.length >= 6), 'años y mazos coinciden con la malla');
done();
