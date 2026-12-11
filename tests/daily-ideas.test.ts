// P91: ideas del día a partir del RSS de Xataka (ya en español). Titulares inventados.
import { dayKey, pickIdeas } from '@/lib/daily-ideas';
import { check, done } from './helpers';

const xml = `<rss><channel><title>Xataka</title><link>https://www.xataka.com</link>
<item><title><![CDATA[La UE aprueba el euro digital ]]></title><link>https://www.xataka.com/a</link></item>
<item><title>Un chip &amp; su &quot;nuevo&quot; récord</title><link>https://www.xataka.com/b</link></item>
<item><title>Sin enlace seguro</title><link>http://x.example/c</link></item>
<item><title>Cuarta noticia &#233;pica</title><link>https://www.xataka.com/d</link></item>
<item><title>Quinta</title><link>https://www.xataka.com/e</link></item></channel></rss>`;
const ideas = pickIdeas(xml);
check(ideas.map((i) => i.title).join('|') === 'La UE aprueba el euro digital|Un chip & su "nuevo" récord|Cuarta noticia épica', 'tres noticias, con entidades y CDATA limpios; sin enlaces no seguros');
check(ideas[0]!.text === 'Hoy en tecnología: «La UE aprueba el euro digital». ¿Lo exploramos?' && ideas[0]!.prompt.includes('https://www.xataka.com/a'), 'propuesta con el titular y enlace en la pregunta');
check(pickIdeas(null).length === 0 && pickIdeas('no es rss').length === 0 && pickIdeas({}).length === 0, 'sin datos, nada');
check(dayKey(new Date(2026, 11, 4)) === '2026-12-04', 'clave del día');
done();
