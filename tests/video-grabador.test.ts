// P096: el grabador de .mp4 (su script de Node y el guion de shell que lo prepara). La grabación real se prueba con scripts/probar-grabador.mjs.
import { GRABADOR_MJS, lineaDeAvance, scriptGrabacion } from '@/lib/video/grabador';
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
done();
