import { readFileSync } from 'node:fs';
import { check, done } from './helpers';

// El 2026-12-27 el usuario mandó dos capturas:
//  1. En el Taller, los botones «Claude Code» y «Acceso total» salían con el texto cortado por abajo. Una franja horizontal de botones
//     (ScrollView) encoge como cualquier otro hijo de una columna cuando la pantalla se queda corta de alto (y más con letra grande):
//     sin `flexShrink: 0` pierde parte de su altura y recorta lo que lleva dentro.
//  2. En «Nuevo proyecto», el teclado tapaba los botones «Cancelar» y «Crear». La hoja usa KeyboardAvoidingView; sin `automaticOffset`
//     mide su posición respecto a su contenedor y no respecto a la ventana, y se sube menos de lo que mide el teclado.

const read = (file: string) => readFileSync(file, 'utf8');
// `TiraDeslizable` (P083) es la franja con el «›»: su contenedor ya lleva `flexShrink: 0` (se comprueba abajo).
const strips = (src: string) => src.split('\n').filter((l) => (l.includes('<ScrollView') && l.includes('horizontal')) || l.includes('<TiraDeslizable'));

// Franjas de botones que quedan sobre una lista: no se encogen. (La de la nota pasó a filas que se acomodan: P062, `nota-botones.test.ts`.)
for (const file of ['src/app/taller.tsx', 'src/app/agenda.tsx', 'src/app/escaner.tsx', 'src/components/finanzas/ui.tsx']) {
  const found = strips(read(file));
  const loose = found.filter((l) => !l.includes('flexShrink: 0') && !l.includes('<TiraDeslizable'));
  check(found.length > 0 && loose.length === 0, `${file}: las franjas horizontales de botones no se encogen`);
}

// La hoja inferior sube lo que mide el teclado desde la ventana, como ya hace Screen.
const sheet = read('src/components/sheet.tsx');
check(/<KeyboardAvoidingView[^>]*behavior="padding"[^>]*automaticOffset/.test(sheet), 'la hoja inferior mide su posición en la ventana (automaticOffset)');
check(/<KeyboardAvoidingView[^>]*automaticOffset/.test(read('src/components/screen.tsx')), 'Screen también lo hace');

check(read('src/components/tira-deslizable.tsx').includes('flexGrow: 0, flexShrink: 0'), 'TiraDeslizable: su contenedor no se encoge');
done();
