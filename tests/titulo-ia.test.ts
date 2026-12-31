// P071 (parte 2): el título de conversación con IA (parte pura: pedido y limpieza de la respuesta).
import { limpiarTitulo, promptTitulo } from '@/lib/titulo-ia';
import { check, done } from './helpers';

// El pedido: corto, en el idioma del mensaje, sin adornos; recorta mensajes largos.
const p = promptTitulo('¿Cómo configuro un servidor SSH en mi PC con Tailscale?');
check(p.includes('máximo 6 palabras') && p.includes('idioma del mensaje'), 'el pedido pide un título corto en el idioma del mensaje');
check(p.includes('¿Cómo configuro un servidor SSH'), 'el pedido incluye el mensaje');
check(promptTitulo('x'.repeat(2000)).length < 900, 'recorta mensajes largos');

// La limpieza: una línea, sin comillas ni «Título:», con tope de largo.
check(limpiarTitulo('"Servidor SSH con Tailscale"') === 'Servidor SSH con Tailscale', 'quita las comillas');
check(limpiarTitulo('Título: Configurar SSH') === 'Configurar SSH', 'quita el prefijo «Título:»');
check(limpiarTitulo('Primera línea\nSegunda línea') === 'Primera línea', 'se queda con la primera línea');
check(limpiarTitulo('  **Plan de viaje**  ') === 'Plan de viaje', 'quita asteriscos y espacios');
check(limpiarTitulo('una dos tres cuatro cinco seis siete ocho nueve').split(' ').length <= 8, 'tope de palabras');
check(limpiarTitulo('x'.repeat(80)).endsWith('…') && limpiarTitulo('x'.repeat(80)).length <= 48, 'tope de largo con …');
check(limpiarTitulo('   ') === '', 'vacío si no hay nada útil');

done();
