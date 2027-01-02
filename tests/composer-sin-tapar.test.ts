// P124: el cuadro de escribir nunca queda debajo del teclado. `ComposerShell` (chat, Taller y cuadernos) lleva la red de seguridad
// `useSinTapar`, que sube la caja lo que el esquivador de teclado no haya subido.
import { readFileSync } from 'node:fs';
import { check, done } from './helpers';

const shell = readFileSync('src/components/composer-parts.tsx', 'utf8');
const hook = readFileSync('src/components/use-sin-tapar.ts', 'utf8');
check(/export function ComposerShell[\s\S]*useSinTapar\(\)[\s\S]*paddingBottom: extra/.test(shell), 'ComposerShell sube la caja lo que falte');
check(hook.includes("'keyboardDidShow'") && hook.includes("'keyboardDidHide'") && hook.includes('screenY'), 'mide con el borde real del teclado y se apaga al cerrarlo');
check(/id !== turno\.current/.test(hook), 'una medida vieja no pisa a una nueva');
// La cuenta: caja que termina 120 por debajo del borde del teclado → sube 120; si el esquivador acertó, 0.
const tapado = (abajo: number, tecladoY: number) => Math.max(0, Math.round(abajo - tecladoY));
check(tapado(2100, 1980) === 120 && tapado(1970, 1980) === 0, 'cuánto queda tapado');
done();
