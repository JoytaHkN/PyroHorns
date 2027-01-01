// P096: el grabador de .mp4 (su script de Node y el guion de shell que lo prepara). La grabación real se prueba con scripts/probar-grabador.mjs.
import { GRABADOR_MJS, lineaDeAvance, planDeEscenas, scriptGrabacion } from '@/lib/video/grabador';
import { accionDeAviso } from '@/lib/video/avisos';
import { guionDeTarjetas, guionDeDiapositivas, PENSAR } from '@/lib/video/guiones';
import { check, done } from './helpers';

check(!GRABADOR_MJS.includes('`') && !GRABADOR_MJS.includes('${'), 'el grabador no lleva plantillas que el empaquetado pudiera alterar');
check(['Page.captureScreenshot', 'Emulation.setDeviceMetricsOverride', 'window.ajustarDurs', 'image2pipe', 'anullsrc', "amix=inputs=2"].every((t) => GRABADOR_MJS.includes(t)), 'el grabador recorre la página, ajusta las duraciones y une video y audio');
check(GRABADOR_MJS.includes('--no-sandbox') && GRABADOR_MJS.includes("'--headless=new'") && GRABADOR_MJS.includes('navegador.kill'), 'Chromium corre sin pantalla, y se cierra al terminar');
check(GRABADOR_MJS.includes('@@p ') && GRABADOR_MJS.includes('@@salida'), 'informa su avance y dónde quedó el video');

const s = scriptGrabacion({ tmp: '/sdcard/Documents/PyroHorns/Aprender/.tmp-x' });
check(['ffmpeg', 'chromium', 'fonts-noto-color-emoji', 'fonts-dejavu-core', 'command -v node'].every((t) => s.includes(t)), 'el guion deja listos los programas, las fuentes (emojis incluidos) y comprueba Node');
check(s.includes("grabar.mjs") && s.includes("plan.json") && s.includes('set -e') && s.indexOf('apt-get') < s.indexOf('grabar.mjs'), 'primero instala lo que falte y luego graba');
check(scriptGrabacion({ tmp: "/a b/it's" }).includes("'/a b/it'\\''s/grabar.mjs'"), 'una ruta con espacios o comillas no rompe el guion');

check(JSON.stringify(lineaDeAvance('@@p 37 Cuadro 4 de 10')) === JSON.stringify({ percent: 37, detail: 'Cuadro 4 de 10' }), 'el avance se lee de la línea @@p');
check(lineaDeAvance('') === null && lineaDeAvance('algo sin formato')?.percent === null, 'lo que no es avance se muestra como texto y lo vacío se ignora');
check((lineaDeAvance('@@p 250 x')?.percent ?? 0) <= 100, 'el porcentaje nunca pasa de 100');
// El plan de escenas: con voz cada una lleva su audio; una tarjeta además el de su respuesta.
const tj = guionDeTarjetas([{ q: '¿Qué es un switch?', a: 'Une equipos de una red.' }], 'Redes');
const conVoz = planDeEscenas(tj, '/t', true);
check(conVoz.length === tj.escenas.length && conVoz.every((e, i) => e.voz === `/t/v${i}.wav`), 'con voz, cada escena lleva su audio');
const tarjeta = conVoz[1];
check(tarjeta?.despues?.voz === '/t/w1.wav' && tarjeta.despues.en > 0 && tarjeta.pensar === PENSAR, 'la tarjeta lleva el audio de su respuesta y su tiempo para pensar');
const mudo = planDeEscenas(tj, '/t', false);
check(mudo.every((e) => e.voz === undefined) && mudo[1]?.despues?.voz === undefined && mudo[1]?.despues?.en === tarjeta?.despues?.en, 'sin voz no hay audios, pero la respuesta sigue llegando a su hora');
check(planDeEscenas(guionDeDiapositivas([{ title: 'T', points: ['x'], notes: '' }], 'C'), '/t', true).every((e) => e.despues === undefined), 'solo las tarjetas tienen algo que decir después');

// Qué hace la app con cada aviso de la página.
const esc = { tipo: 'escena' as const, narracion: 'Hola', despues: { en: 5, texto: 'Respuesta' } };
check(JSON.stringify(accionDeAviso(esc, true)) === JSON.stringify({ decir: [{ texto: 'Hola', en: 0 }, { texto: 'Respuesta', en: 5 }], callar: true }), 'con la voz encendida lee la escena y, a su hora, lo que va después');
check(accionDeAviso(esc, false).decir.length === 0 && accionDeAviso(esc, false).callar, 'con la voz apagada no dice nada (la voz por defecto)');
check(accionDeAviso({ tipo: 'estado', jugando: false }, true).callar && !accionDeAviso({ tipo: 'estado', jugando: true }, true).callar, 'al pausar se calla');
check(accionDeAviso({ tipo: 'fin' }, true).callar, 'al terminar se calla');
done();
