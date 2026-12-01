// P57: formatos del formulario de perfil. Datos inventados.
import { COUNTRIES, dialOf } from '@/data/countries';
import { PROFILE_FIELDS } from '@/data/profile';
import { daysIn, emailSuggestions, formatBirth, formatPhone, inList, normalizeWeb, parseBirth, toggleInList } from '@/lib/profile-format';
import { check, done } from './helpers';

check(formatBirth({ day: 5, month: 3, year: 1990 }) === '05/03/1990' && formatBirth({ day: 5, month: 3 }) === null, 'la barra se pone sola, con las tres partes');
check(formatBirth({ day: 31, month: 2, year: 2001 }) === '28/02/2001' && daysIn(2, 2000) === 29 && daysIn(2) === 29, 'no deja fechas que no existen');
check(parseBirth('5-3-1990').month === 3 && !parseBirth('31/02/2001').day && !parseBirth('marzo').year, 'lee lo ya guardado');
check(formatPhone('+56912345678') === '+56 9 1234 5678' && formatPhone('912345678') === '9 1234 5678', 'espacios solos en el teléfono');
check(formatPhone('+591 71234567') === '+591 7123 4567' && formatPhone('+56') === '+56' && formatPhone('abc') === '', 'prefijos largos y vacíos');
check(toggleInList('', 'Español') === 'Español' && toggleInList('Español', 'Inglés') === 'Español, Inglés', 'las comas se ponen solas');
check(toggleInList('español, Inglés', 'Español') === 'Inglés' && inList('ingles', 'Inglés'), 'quitar sin importar tildes ni mayúsculas');
check(emailSuggestions('ana')[0] === 'ana@gmail.com' && emailSuggestions('ana@ho').join() === 'ana@hotmail.com', 'completa el correo');
check(!emailSuggestions('ana@gmail.com').length && !emailSuggestions('ana@empresa.cl').length && !emailSuggestions('').length, 'sin sugerencias cuando no hacen falta');
check(normalizeWeb('ejemplo.cl') === 'https://ejemplo.cl' && normalizeWeb('http://ejemplo.cl') === 'http://ejemplo.cl' && normalizeWeb(' ') === '', 'sitio web');
check(dialOf('Chile') === '56' && COUNTRIES.length > 190 && new Set(COUNTRIES.map((c) => c.name)).size === COUNTRIES.length && COUNTRIES.every((c) => c.name && /^\d+$/.test(c.dial)), 'lista de países completa y sin repetidos');
check(PROFILE_FIELDS.filter((f) => f.kind === 'choice' || f.kind === 'multi').every((f) => f.options?.length && new Set(f.options).size === f.options.length), 'cada lista tiene opciones');
done();
