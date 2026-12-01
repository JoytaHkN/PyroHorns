// P53: vías de búsqueda (sin Gemini ni ventana oculta).
import { givesResults, googleUrl, SEARCH_ENGINES } from '@/lib/search/engines';
import { check, done } from './helpers';

check(googleUrl(' qué es Linux ') === 'https://www.google.com/search?udm=50&hl=es&q=qu%C3%A9%20es%20Linux', 'solo sale la pregunta');
check(SEARCH_ENGINES.map((e) => e.id).join() === 'auto,exa,ddg,google-browser', 'cuatro vías: sin Gemini ni ventana oculta');
check(givesResults('auto') && givesResults('exa') && givesResults('ddg') && !givesResults('google-browser'), 'qué vías resumen resultados');
done();
