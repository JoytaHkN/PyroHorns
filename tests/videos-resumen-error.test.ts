import { nombreParaCarpeta, resumenError } from '@/lib/videos-descarga';
import { check, done } from './helpers';

const java = "no se pudo guardar en Carpeta «Ejemplo»: Error: Call to function 'FileSystemFile.copy' has been rejected.\n→ Caused by: java.lang.IllegalArgumentException: Failed to determine if primary:Ejemplo/Video [abc].mp4 is child of primary:Ejemplo: java.io.FileNotFoundException: Missing file";
const r = resumenError(java);
check(r.resumen.startsWith('No se pudo guardar en Carpeta «Ejemplo»: Android no dejó escribir ahí'), 'el error de Java se cuenta en español');
check(r.detalle === java, 'el texto técnico se conserva para verlo plegado');
check(!/java|Exception/.test(r.resumen), 'el resumen no trae jerga de Java');
check(resumenError('El video ya no está disponible').detalle === undefined, 'lo que ya está en cristiano no se toca');
check(resumenError('Error: ENOSPC: no space left').resumen.includes('espacio'), 'sin espacio se dice');
// P092: el nombre con el que se crea el video en una carpeta elegida no lleva corchetes y no repite uno existente.
check(nombreParaCarpeta('Video by ejemplo [AbCd123].mp4', []) === 'Video by ejemplo (AbCd123).mp4', 'los corchetes pasan a paréntesis');
check(nombreParaCarpeta('a/b:c?.mp4', []) === 'a b c.mp4', 'los signos que cambian los proveedores se quitan');
check(nombreParaCarpeta('Video.mp4', ['Video.mp4']) === 'Video (1).mp4', 'si ya existe se añade (1)');
check(nombreParaCarpeta('Video.mp4', ['video.mp4', 'Video (1).mp4']) === 'Video (2).mp4', 'y el siguiente libre, sin distinguir mayúsculas');
check(nombreParaCarpeta('   ', []) === 'video', 'un nombre vacío no deja el archivo sin nombre');
check(nombreParaCarpeta('pista.m4a', []) === 'pista.m4a', 'una extensión normal no se toca');

done();
