// P91: ideas del día a partir de la portada de Hacker News. Titulares inventados.
import { cleanIdea, dayKey, pickIdeas } from '@/lib/daily-ideas';
import { check, done } from './helpers';

const front = {
  hits: [
    { title: 'A new open-weight LLM beats GPT on coding', url: 'https://a.example', points: 900, objectID: '1' },
    { title: 'My grandmother’s bread recipe', url: 'https://b.example', points: 1200, objectID: '2' },
    { title: 'Ask HN: What are you working on?', points: 800, objectID: '3' },
    { title: 'Rust compiler gets 2x faster', url: 'https://c.example', points: 500, objectID: '4' },
    { title: 'Linux kernel 7.0 released', url: 'https://d.example', points: 700, objectID: '5' },
    { title: 'Quantum chip from a startup', url: 'https://e.example', points: 100, objectID: '6' },
  ],
};
const ideas = pickIdeas(front);
check(ideas.map((i) => i.title).join('|') === 'A new open-weight LLM beats GPT on coding|Linux kernel 7.0 released|Rust compiler gets 2x faster', 'tres técnicas con más puntos; sin recetas ni «Ask HN»');
check(ideas[0]!.text.includes('¿Construimos algo parecido?') && ideas[0]!.prompt.includes('https://a.example'), 'propuesta con el titular y enlace en la pregunta');
check(pickIdeas(null).length === 0 && pickIdeas({}).length === 0, 'sin datos, nada');
check(dayKey(new Date(2026, 11, 4)) === '2026-12-04', 'clave del día');
check(cleanIdea('«Sale un LLM abierto que programa mejor que GPT: ¿lo replicamos?»') === 'Sale un LLM abierto que programa mejor que GPT: ¿lo replicamos?', 'limpia comillas');
check(cleanIdea('Hola') === null && cleanIdea('Una frase larga sin pregunta alguna al final de todo') === null, 'sin pregunta o muy corta: no sirve');
done();
