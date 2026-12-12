import { ARTIFACTS, artifactPrompt, cleanArtifact, parseCards, pickContext } from '@/lib/estudio';
import { useMazos } from '@/store/mazos';
import { check, done } from './helpers';

const texts = Array.from({ length: 40 }, (_, i) => `Fragmento ${i} ` + 'x'.repeat(690));
const ctx = pickContext(texts, 4500);
check(ctx.length <= 4600 && ctx.includes('Fragmento 0 ') && ctx.includes('Fragmento 3') && /Fragmento (2[0-9]|3[0-9])/.test(ctx), 'el contexto se reparte por todo el cuaderno y respeta el tope');
check(pickContext(['corto'], 4500) === 'corto' && pickContext([], 10) === '', 'cuadernos cortos o vacíos');
check(ARTIFACTS.length === 15 && new Set(ARTIFACTS.map((a) => a.id)).size === 15 && ARTIFACTS.every((a) => a.ask || a.id === 'duo' || a.id === 'libre') && artifactPrompt(ARTIFACTS[0]!, 'texto', 'Redes').includes('Redes') && artifactPrompt(ARTIFACTS[0]!, 'texto', 'Redes').includes('no lo inventes'), 'el prompt trae el tema y pide no inventar');
const cards = parseCards('1. **P:** ¿Qué es una VLAN?\n   R: Una red lógica separada.\n- Pregunta 2: ¿Qué es STP?\n- Respuesta: Evita bucles.\nP: sin respuesta');
check(cards.length === 2 && cards[0]!.q === '¿Qué es una VLAN?' && cards[1]!.a === 'Evita bucles.', 'lee tarjetas aunque el modelo numere o use negritas');
check(cleanArtifact('<think>mmm</think>Hola') === 'Hola', 'quita el razonamiento');
const n1 = useMazos.getState().add('d', 'Redes', cards);
const n2 = useMazos.getState().add('d', 'Redes', [...cards, { q: 'Nueva', a: 'x' }]);
check(n1 === 2 && n2 === 1 && useMazos.getState().decks.d!.cards.length === 3 && new Set(useMazos.getState().decks.d!.cards.map((c) => c.id)).size === 3, 'el mazo no repite preguntas ni identificadores');
done();
