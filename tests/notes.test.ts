// F28-1 + P30-1: notas propias y «busca en mis notas». Datos inventados.
import { noteSnippet, noteTitle, searchNotes } from '@/lib/notes';
import { noteQuery } from '@/lib/assistant/notes-query';
import { needsContactCheck, goesToWeb } from '@/lib/voice/names';
import type { AgendaItem } from '@/types/chat';
import { check, done } from './helpers';

const note = (id: string, text: string, extra: Partial<AgendaItem> = {}): AgendaItem => ({ id, kind: 'note', text, createdAt: 1, ...extra });
const notes = [
  note('a', 'Comprar pan y leche\nNo olvidar la mantequilla', { createdAt: 10 }),
  note('b', 'Ideas para el viaje a Coyhaique: llevar abrigo', { title: 'Viaje al sur', createdAt: 20, updatedAt: 30 }),
  note('c', 'Reunión con el equipo el viernes', { createdAt: 5 }),
  { id: 't', kind: 'task' as const, text: 'Pagar la cuenta del pan', createdAt: 40 },
];

check(noteTitle(notes[0]!) === 'Comprar pan y leche' && noteTitle(notes[1]!) === 'Viaje al sur', 'título: el escrito o la primera línea');
check(noteTitle(note('z', '   \n\nlínea tarde')) === 'línea tarde' && noteTitle(note('y', 'x'.repeat(100))).length <= 60, 'título sin líneas vacías y acotado');
check(searchNotes(notes, 'pan').map((n) => n.id).join() === 'a', 'solo notas, no tareas');
check(searchNotes(notes, 'reunion').map((n) => n.id).join() === 'c' && searchNotes(notes, 'REUNIÓN').length === 1, 'sin tildes ni mayúsculas');
check(searchNotes(notes, 'viaje sur').map((n) => n.id).join() === 'b', 'todas las palabras, también en el título');
check(searchNotes(notes, 'abrigo mantequilla').length === 0, 'si falta una palabra no sale');
check(searchNotes(notes, '').map((n) => n.id).join() === 'b,a,c', 'sin búsqueda: las más recientes primero');
check(searchNotes(notes, 'pan', 0).length === 0 && searchNotes(notes, '', 2).length === 2, 'límite');
const snip = noteSnippet(notes[1]!, 'abrigo');
check(snip.includes('abrigo') && snip.length <= 90, 'fragmento donde está lo buscado');
check(noteSnippet(note('s', 'a'.repeat(300)), '').endsWith('…') && !noteSnippet(note('s2', 'corta'), '').endsWith('…'), 'fragmento largo se corta');

const q = (t: string) => noteQuery(t);
check(q('busca en mis notas el viaje') === 'viaje' && q('Busca en mis notas sobre Coyhaique') === 'coyhaique', 'busca en mis notas');
check(q('¿qué apunté sobre el viaje?') === 'viaje' && q('qué anoté de la reunión') === 'reunion', 'qué apunté');
check(q('tengo alguna nota sobre el pan') === 'pan' && q('qué notas tengo sobre el equipo') === 'equipo', 'tengo notas sobre');
check(q('muéstrame mis notas') === '' && q('dime mis notas') === '', 'sin tema: lista las últimas');
check(q('busca en internet qué es Linux') === null && q('anota comprar pan') === null && q('busca a Ana en mis contactos') === null, 'otras órdenes no');
check(q('busca en mis notas') === '', 'solo «busca en mis notas» lista');
check(!goesToWeb('busca en mis notas el viaje') && !needsContactCheck('busca en mis notas el viaje', () => false), 'ni va a internet ni se repasa como nombre');
done();
