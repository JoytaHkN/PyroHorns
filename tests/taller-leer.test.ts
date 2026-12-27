import { existsSync, readFileSync } from 'node:fs';
import { PANTALLAS_EXCLUIDAS } from '@/lib/herramientas';
import { tabIdFor } from '@/lib/tab-routing';
import { check, done } from './helpers';

// El 2026-12-27 el usuario pidió «poder ver y copiar texto desde las demás conversaciones aun cuando se esté trabajando en otra sesión».
// Con el agente trabajando, la lista de conversaciones solo decía «detenlo primero» y no dejaba ver nada. Ahora esa conversación se abre
// en una pantalla de solo lectura. Aquí se vigila que la pantalla exista, esté registrada y de verdad no cambie nada.

const read = (file: string) => readFileSync(file, 'utf8');
const screen = 'src/app/taller-leer.tsx';
const rows = 'src/components/conversation-readonly.tsx';
const list = read('src/app/taller-conversaciones.tsx');

check(existsSync(screen) && existsSync(rows), 'la pantalla de lectura existe');
check(tabIdFor('/taller-leer') === 'projects', 'pertenece a la pestaña de Proyectos, como la lista de conversaciones');
check(typeof PANTALLAS_EXCLUIDAS['taller-leer'] === 'string', 'está registrada como pantalla que se abre desde otra');

// Solo lee: no usa el agente ni escribe en las conversaciones guardadas.
for (const file of [screen, rows]) {
  const src = read(file);
  check(!/getState\(\)/.test(src), `${file}: no escribe en ningún almacén (sin getState)`);
  check(!/useAgent\b/.test(src), `${file}: no toca al agente`);
  const fromAgent = /import \{([^}]*)\} from '@\/store\/agent'/.exec(src)?.[1]?.split(',').map((x) => x.trim()).filter(Boolean) ?? [];
  check(fromAgent.every((x) => x === 'AGENT_NAME'), `${file}: del almacén del agente solo toma los nombres`);
}
check(/useConvs\(\(s\) => s\.list\.find/.test(read(screen)), 'lee la conversación del almacén, así que se actualiza si el agente la sigue escribiendo');

// La lista: con el agente trabajando se abre para leer (ya no es solo un aviso) y el menú ofrece leer siempre.
check(/readOnlyVerdict\(verdict\)\) return read\(c\)/.test(list), 'con el agente trabajando o abierta en otro chat, tocar la conversación la abre para leer');
check(list.includes("pathname: '/taller-leer'"), 'la lista abre la pantalla de lectura');
check(!list.includes('El agente está trabajando'), 'ya no hay un aviso sin salida («El agente está trabajando: detenlo primero»)');
check(list.includes('Leer y copiar'), 'el menú de pulsación larga ofrece leer y copiar');

done();
