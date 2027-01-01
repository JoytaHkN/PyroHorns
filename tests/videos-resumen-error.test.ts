import { resumenError } from '@/lib/videos-descarga';
import { check, done } from './helpers';

const java = "no se pudo guardar en Carpeta «Ejemplo»: Error: Call to function 'FileSystemFile.copy' has been rejected.\n→ Caused by: java.lang.IllegalArgumentException: Failed to determine if primary:Ejemplo/Video [abc].mp4 is child of primary:Ejemplo: java.io.FileNotFoundException: Missing file";
const r = resumenError(java);
check(r.resumen.startsWith('No se pudo guardar en Carpeta «Ejemplo»: Android no dejó escribir ahí'), 'el error de Java se cuenta en español');
check(r.detalle === java, 'el texto técnico se conserva para verlo plegado');
check(!/java|Exception/.test(r.resumen), 'el resumen no trae jerga de Java');
check(resumenError('El video ya no está disponible').detalle === undefined, 'lo que ya está en cristiano no se toca');
check(resumenError('Error: ENOSPC: no space left').resumen.includes('espacio'), 'sin espacio se dice');
done();
