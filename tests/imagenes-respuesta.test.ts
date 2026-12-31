// P053: las imágenes que el agente nombra salen en el chat. Rutas inventadas.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { candidatas, GUIA_IMAGENES, imagenesDeRespuesta, rutasDeImagenes } from '@/lib/imagenes-respuesta';
import { GUIA_TALLER } from '@/lib/bloques-chat';
import { check, done } from './helpers';

const texto = 'Las imágenes están en `Carpeta Ejemplo/maquetas/iconos/opciones.png` y `opciones-2.png`. También ![logo](/workspace/demo/logo.jpg) y /sdcard/Pictures/foto.webp.';
const rutas = rutasDeImagenes(texto);
check(rutas[0] === 'Carpeta Ejemplo/maquetas/iconos/opciones.png', 'ruta con espacios entre comillas invertidas');
check(rutas[1] === 'Carpeta Ejemplo/maquetas/iconos/opciones-2.png', 'un nombre suelto toma la carpeta de la anterior');
check(rutas.includes('/workspace/demo/logo.jpg') && rutas.includes('/sdcard/Pictures/foto.webp'), 'imagen de Markdown y ruta suelta');
check(rutasDeImagenes('mira https://ejemplo.com/a.png y `https://x.org/b.jpg`').length === 0, 'no toma direcciones de internet como archivos');
check(rutasDeImagenes('sin imágenes aquí, solo `app.tsx` y notas.md').length === 0, 'sin imágenes, nada');
check(rutasDeImagenes('`a/b.png` y otra vez `a/b.png`').length === 1, 'sin repetir');

const raices = { proyecto: '/sdcard/Proyectos/Demo/app', workspace: '/data/ws', otras: ['/sdcard/Proyectos/Demo'] };
check(candidatas('/workspace/demo/logo.jpg', raices)[0] === '/data/ws/demo/logo.jpg', '/workspace de Debian → la carpeta del teléfono');
check(candidatas('/storage/emulated/0/x.png', raices)[0] === '/sdcard/x.png', '/storage/emulated/0 → /sdcard');
check(candidatas('assets/x.png', raices)[0] === '/sdcard/Proyectos/Demo/app/assets/x.png', 'relativa: primero dentro del proyecto');
check(candidatas('Demo/maquetas/x.png', raices).includes('/sdcard/Proyectos/Demo/maquetas/x.png'), 'relativa a una carpeta de más arriba');
check(candidatas('/root/repos/app/img/x.png', raices).includes('/sdcard/Proyectos/Demo/app/img/x.png'), 'la ruta de Debian del proyecto, por su nombre');
check(!candidatas('../../../../../x.png', raices).some((p) => p.includes('..')), 'sin «..» en lo que se mira');

const hay = new Set(['/sdcard/Proyectos/Demo/maquetas/iconos/opciones.png', '/data/ws/demo/logo.jpg']);
const imgs = imagenesDeRespuesta(texto.replace(/Carpeta Ejemplo/g, 'Demo'), raices, (p) => hay.has(p));
check(imgs.length === 2 && imgs[0]!.uri === 'file:///sdcard/Proyectos/Demo/maquetas/iconos/opciones.png' && imgs[1]!.nombre === 'logo.jpg', 'solo las que existen, como file://');
check(imagenesDeRespuesta('`Demo/a b.png`', raices, (p) => p === '/sdcard/Proyectos/Demo/a b.png')[0]?.uri === 'file:///sdcard/Proyectos/Demo/a%20b.png', 'espacios codificados en la dirección');
check(imagenesDeRespuesta('`a.png`', raices, () => { throw new Error('x'); }).length === 0, 'un error al mirar el disco no rompe el chat');

check(GUIA_TALLER.includes(GUIA_IMAGENES), 'se les pide a los agentes del Taller');
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
check(read('src/app/taller-chat.tsx').includes('<ImagenesDeRespuesta text={body} path={path} />'), 'el chat del Taller las dibuja');
check(read('src/components/conversation-readonly.tsx').includes('<ImagenesDeRespuesta'), 'también al leer otra conversación');
done();
