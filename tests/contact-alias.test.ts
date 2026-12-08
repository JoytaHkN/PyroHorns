// Alias de contactos. Nombres inventados.
import { aliasKey, resolveAlias, teachesAlias } from '@/lib/contact-alias';
import { check, done } from './helpers';

const is = (text: string, said: string, saved: string) => {
  const a = teachesAlias(text);
  check(a?.said.toLowerCase() === said && a.saved.toLowerCase() === saved, `«${text}» → ${JSON.stringify(a)}`);
};
is('Mamá es igual a Ma.', 'mamá', 'ma');
is('Te digo que el contacto de mamá es igual al contacto que se llama Ma', 'mamá', 'ma');
is('mi mamá la tengo guardada como Ma', 'mamá', 'ma');
is('Cuando diga jefe, llama a Don Luis', 'jefe', 'don luis');
check(!teachesAlias('2 es igual a dos') && !teachesAlias('¿Qué es la UF?') && !teachesAlias('llama a mamá') && !teachesAlias('Madrid es igual a Roma'), 'una frase cualquiera no enseña nada');
const learned = [{ id: '1', heard: aliasKey('Mamá'), meant: 'Ma', confirmed: true, uses: 0, createdAt: 0 }];
check(resolveAlias('mi mamá', learned) === 'Ma' && resolveAlias('mama', learned) === 'Ma' && resolveAlias('papá', learned) === 'papá', 'al llamar usa el nombre guardado');
done();
