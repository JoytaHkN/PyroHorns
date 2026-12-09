import { MALLA } from '@/data/ciber';
import { LABS, labText, labsFor } from '@/data/labs';
import { parseBlocks } from '@/components/markdown-parse';
import { check, done } from './helpers';

const ids = new Set(MALLA.flatMap((b) => b.subjects).map((s) => s.id));
check(LABS.every((l) => ids.has(l.subject)), 'cada laboratorio es de una asignatura de la malla');
check(labsFor('conmut').length === 1, 'la asignatura en curso tiene laboratorio');
check(LABS.every((l) => l.script.startsWith('mkdir -p ~/lab/') && !/\b(sudo|iptables|nft|ip link|tcpdump)\b/.test(l.script)), 'cada uno en su carpeta y sin lo que PRoot no puede');
check(LABS.every((l) => parseBlocks(labText(l)).filter((b) => b.kind === 'code').length === 1), 'las órdenes quedan en un bloque que se envía a la terminal');
done();
