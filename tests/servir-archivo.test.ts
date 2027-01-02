import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { leerUrlServidor, pararServidorScript, servirArchivoScript, tokenValido } from '../src/lib/servir-archivo';
import { check, done } from './helpers';

const tira = (f: () => unknown) => { try { f(); return false; } catch { return true; } };
check(tira(() => servirArchivoScript('relativa.mp4', 'a'.repeat(16))) && tira(() => servirArchivoScript('/x/../y.mp4', 'a'.repeat(16))) && tira(() => servirArchivoScript('/x.mp4', 'zz')), 'rutas y claves inválidas rechazadas');
check(tokenValido('0123456789abcdef') && !tokenValido('ABC') && !tokenValido('a; rm'), 'tokenValido');
check(pararServidorScript().includes('[p]h-servir[.]py') && !pararServidorScript().includes('claude'), 'parar solo toca su servidor');

const dir = mkdtempSync(join(tmpdir(), 'srv-'));
const ruta = join(dir, "vídeo de prueba 'x'.mp4");
const datos = Buffer.from(Array.from({ length: 5000 }, (_, i) => i % 251));
writeFileSync(ruta, datos);
writeFileSync(join(dir, 'secreto.txt'), 'no debe salir');
const token = '0123456789abcdef0123456789abcdef';
const script = servirArchivoScript(ruta, token, 18899, 5);
check(!script.replace(/\[p\]h-servir\[\.\]py/g, '').includes('ph-servir.py'), 'el script no contiene su propio nombre entero (no se mata a sí mismo)');
const hijo = spawn('sh', ['-c', script], { stdio: ['ignore', 'pipe', 'pipe'] });
let salida = '';
hijo.stdout.on('data', (d) => (salida += d));
for (let i = 0; i < 50 && !leerUrlServidor(salida); i++) await new Promise((r) => setTimeout(r, 100));
const url = leerUrlServidor(salida);
check(!!url && url.includes(token), 'el servidor imprime su dirección con clave');
if (url) {
  const local = url.replace(/http:\/\/[\d.]+:/, 'http://127.0.0.1:');
  const todo = await fetch(local);
  check(todo.status === 200 && Buffer.from(await todo.arrayBuffer()).equals(datos) && todo.headers.get('accept-ranges') === 'bytes', 'entrega el archivo completo');
  const parte = await fetch(local, { headers: { Range: 'bytes=100-199' } });
  check(parte.status === 206 && parte.headers.get('content-range') === 'bytes 100-199/5000' && Buffer.from(await parte.arrayBuffer()).equals(datos.subarray(100, 200)), 'responde rangos (para adelantar)');
  const cola = await fetch(local, { headers: { Range: 'bytes=-50' } });
  check(cola.status === 206 && Buffer.from(await cola.arrayBuffer()).equals(datos.subarray(4950)), 'rango del final');
  const malo = await fetch(local.replace(token, 'f'.repeat(32)));
  check(malo.status === 404, 'sin la clave no entrega nada');
  const otro = await fetch(`http://127.0.0.1:18899/${token}/secreto.txt`);
  check(otro.status === 404, 'no sirve otros archivos de la carpeta');
}
hijo.kill();
done();
