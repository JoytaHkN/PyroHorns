import { check, done } from './helpers';
import { amigable, causaDe, esErrorTecnico } from '@/lib/error-amigable';

const debian = new Error("Call to function 'PyroHornsTerminal.agentStart' has been rejected.\n→ Caused by: java.lang.IllegalStateException: Falta Debian (menú → Terminal Debian).");
check(causaDe(debian.message) === 'Falta Debian (menú → Terminal Debian).', 'causa sin la clase Java');
check(amigable(debian).texto.includes('Linux (Debian)') && !amigable(debian).cancelado, 'falta Debian → lo explica y dice qué hacer');
const cancel = new Error("Error: Call to function 'FileSystem.pickDirectoryAsync' has been rejected.\n→ Caused by: The file picker was cancelled by the user");
check(amigable(cancel).cancelado, 'cancelar el selector no es un error');
const archivo = new Error("Call to function 'PyroHornsLlama.shareFile' has been rejected.\n→ Caused by: java.lang.IllegalStateException: El archivo ya no está.");
check(amigable(archivo).texto === 'El archivo ya no está.', 'una causa ya en español se muestra sola');
check(amigable(new Error('Connection reset')).texto === 'Connection reset', 'un texto normal pasa tal cual');
check(esErrorTecnico('java.lang.NullPointerException'), 'detecta Java');
check(!esErrorTecnico('Falta el modelo'), 'no toca lo que ya es claro');
const raro = new Error("Call to function 'X.y' has been rejected. → Caused by: java.lang.RuntimeException: boom failed");
check(!amigable(raro).texto.includes('java') && amigable(raro).texto.includes('Algo salió mal'), 'causa técnica desconocida → texto general');

done();
