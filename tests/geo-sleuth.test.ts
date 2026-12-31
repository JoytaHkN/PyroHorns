// P070: ubicar fotos sin GPS con geo-sleuth. Prueba lo puro (parser tolerante, pasos, petición) y ejecuta los guiones
// reales en bash contra un HOME temporal (uv, curl, chromium y agente simulados; sin red). Datos siempre inventados.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { check, done } from './helpers';
import { GEO_SLEUTH } from '@/lib/instalar-todo';
import {
  UV,
  formatRadio,
  osmUrlDeCoordenadas,
  parseGeoResultado,
  pasoGeoAvanzado,
  chromiumWrapperScript,
  scriptGeoSleuth,
  textoPedidoGeo,
  uvInstallScript,
} from '@/lib/geo-sleuth';
import { itemDesdeExif } from '@/lib/photo-location';

interface RunOut { code: number; out: string }

function runBash(script: string, env: Record<string, string> = {}): Promise<RunOut> {
  return new Promise<RunOut>((resolve) => {
    const child = spawn('bash', ['-c', script], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env } });
    let out = '';
    const timer = setTimeout(() => child.kill('SIGKILL'), 20_000);
    child.stdout.on('data', (d) => { out += String(d); });
    child.stderr.on('data', (d) => { out += String(d); });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, out });
    });
  });
}

function escribeExe(ruta: string, contenido: string): void {
  mkdirSync(join(ruta, '..'), { recursive: true });
  writeFileSync(ruta, contenido);
  chmodSync(ruta, 0o755);
}

function homeTemporal(nombre: string): string {
  const dir = mkdtempSync(join(tmpdir(), `geo-prueba-${nombre}-`));
  mkdirSync(join(dir, 'home'), { recursive: true });
  mkdirSync(join(dir, 'bin'), { recursive: true });
  mkdirSync(join(dir, 'tmp'), { recursive: true });
  return dir;
}

async function main() {
  // === 1. Fijaciones S12-C ===
  check(UV.version === '0.14.0' && UV.arm64.url.includes('0.14.0') && UV.amd64.url.includes('0.14.0'), 'uv fijado en 0.14.0');
  check(/^[0-9a-f]{64}$/.test(UV.arm64.sha256) && /^[0-9a-f]{64}$/.test(UV.amd64.sha256) && String(UV.arm64.sha256) !== String(UV.amd64.sha256), 'huellas SHA-256 de uv arm64 y amd64 presentes y distintas');
  check(GEO_SLEUTH.commit === '4f62919e0df45241148ccdd681bf51521a644534' && GEO_SLEUTH.repo.includes('Oldcircle/geo-sleuth'), 'geo-sleuth sigue fijado al commit verificado (MIT)');

  // === 2. uvInstallScript ejecutado de verdad ===
  {
    // a) Ya está uv: no descarga nada
    const t = homeTemporal('uv-ya');
    mkdirSync(join(t, 'home/.local/bin'), { recursive: true });
    escribeExe(join(t, 'home/.local/bin/uv'), '#!/bin/sh\necho 0.14.0\n');
    escribeExe(join(t, 'bin/curl'), '#!/bin/sh\ntouch ' + join(t, 'curl-llamado') + '\nexit 99\n');
    const r = await runBash(uvInstallScript(), { HOME: join(t, 'home'), PATH: `${join(t, 'home/.local/bin')}:${join(t, 'bin')}:${process.env.PATH}`, TMPDIR: join(t, 'tmp') });
    check(r.code === 0 && !existsSync(join(t, 'curl-llamado')), 'uv ya instalado: no vuelve a descargar ni llama a curl');
    rmSync(t, { recursive: true, force: true });
  }
  {
    // b) Arquitectura no soportada: avisa y sale 7
    const t = homeTemporal('uv-arch');
    escribeExe(join(t, 'bin/uname'), '#!/bin/sh\necho riscv64\n');
    const r = await runBash(uvInstallScript(), { HOME: join(t, 'home'), PATH: `${join(t, 'bin')}:/usr/bin:/bin`, TMPDIR: join(t, 'tmp') });
    check(r.code === 7 && r.out.includes('@@UV_ARCH:riscv64'), 'arquitectura desconocida: falla con @@UV_ARCH y código 7');
    rmSync(t, { recursive: true, force: true });
  }
  {
    // c) Huella incorrecta: aborta antes de instalar y borra temporales
    const t = homeTemporal('uv-hash');
    escribeExe(join(t, 'bin/uname'), '#!/bin/sh\necho aarch64\n');
    escribeExe(join(t, 'bin/curl'), '#!/bin/sh\nwhile [ $# -gt 0 ]; do if [ "$1" = "-o" ]; then echo basura > "$2"; shift; fi; shift; done\n');
    const r = await runBash(uvInstallScript(), { HOME: join(t, 'home'), PATH: `${join(t, 'bin')}:/usr/bin:/bin`, TMPDIR: join(t, 'tmp') });
    check(r.code === 7 && r.out.includes('@@UV_ERROR'), 'SHA-256 que no coincide: aborta con @@UV_ERROR (código 7)');
    check(!existsSync(join(t, 'home/.local/bin/uv')), 'no instala el binario cuando la huella no cuadra');
    check(readdirSync(join(t, 'tmp')).length === 0, 'limpia el directorio temporal tras el fallo (trap EXIT)');
    rmSync(t, { recursive: true, force: true });
  }
  {
    // d) Camino feliz con un tar.gz de juguete y su huella real calculada aquí
    const t = homeTemporal('uv-ok');
    mkdirSync(join(t, 'paquete/uv-aarch64-unknown-linux-gnu'), { recursive: true });
    writeFileSync(join(t, 'paquete/uv-aarch64-unknown-linux-gnu/uv'), '#!/bin/sh\necho uv-falso "$@"\n');
    writeFileSync(join(t, 'paquete/uv-aarch64-unknown-linux-gnu/uvx'), '#!/bin/sh\necho uvx-falso\n');
    const tarPath = join(t, 'uv-falso.tar.gz');
    await runBash(`tar -czf "${tarPath}" -C "${join(t, 'paquete')}" uv-aarch64-unknown-linux-gnu`);
    const huella = createHash('sha256').update(readFileSync(tarPath)).digest('hex');
    escribeExe(join(t, 'bin/uname'), '#!/bin/sh\necho aarch64\n');
    escribeExe(join(t, 'bin/curl'), `#!/bin/sh\nwhile [ $# -gt 0 ]; do if [ "$1" = "-o" ]; then cp "${tarPath}" "$2"; shift; fi; shift; done\n`);
    const guion = uvInstallScript().replaceAll(UV.arm64.sha256, huella);
    const r = await runBash(guion, { HOME: join(t, 'home'), PATH: `${join(t, 'bin')}:/usr/bin:/bin`, TMPDIR: join(t, 'tmp') });
    const uvDest = join(t, 'home/.local/bin/uv');
    check(r.code === 0 && existsSync(uvDest) && existsSync(join(t, 'home/.local/bin/uvx')) && (statSync(uvDest).mode & 0o111) !== 0, 'con huella correcta instala uv y uvx ejecutables en ~/.local/bin');
    check(readdirSync(join(t, 'tmp')).length === 0, 'también borra temporales cuando sale bien');
    rmSync(t, { recursive: true, force: true });
  }

  // === 3. Wrapper de Chromium para búsqueda inversa ===
  {
    const t = homeTemporal('chromium');
    const cruta = join(t, 'bin/chromium');
    escribeExe(cruta, `#!/bin/sh\nprintf '%s\\n' "$@" > "${join(t, 'args.txt')}"\n`);
    const r = await runBash(chromiumWrapperScript(), { HOME: join(t, 'home'), PATH: `${join(t, 'bin')}:/usr/bin:/bin` });
    const chrome = join(t, 'home/.local/bin/google-chrome');
    const texto = existsSync(chrome) ? readFileSync(chrome, 'utf8') : '';
    check(r.code === 0 && existsSync(chrome) && existsSync(join(t, 'home/.local/bin/google-chrome-stable')), 'crea google-chrome y google-chrome-stable en ~/.local/bin');
    check(texto.includes(cruta) && texto.includes('--no-sandbox') && texto.includes('--disable-dev-shm-usage') && !texto.includes('$B'), 'el wrapper apunta al Chromium real con --no-sandbox (sin $B sin expandir)');
    await runBash(`"${chrome}" --headless "arg con espacios"`);
    const args = readFileSync(join(t, 'args.txt'), 'utf8');
    check(args.includes('--no-sandbox') && args.includes('--headless') && args.includes('arg con espacios'), 'al ejecutarlo pasa las banderas de seguridad y respeta "$@"');
    rmSync(t, { recursive: true, force: true });
  }

  // === 4. Guion completo scriptGeoSleuth ejecutado en bash ===
  {
    const t = homeTemporal('guion-sin-skill');
    escribeExe(join(t, 'bin/git'), '#!/bin/sh\necho "sin red" >&2\nexit 1\n');
    const r = await runBash(scriptGeoSleuth({ carpeta: join(t, 'work'), orden: 'true' }), { HOME: join(t, 'home'), PATH: `${join(t, 'bin')}:/usr/bin:/bin`, TMPDIR: join(t, 'tmp') });
    check(r.code === 4 && r.out.includes('@@SIN_GEO'), 'si falta la habilidad y no se puede clonar: @@SIN_GEO y sale 4 (relevo al siguiente agente)');
    rmSync(t, { recursive: true, force: true });
  }
  {
    const t = homeTemporal('guion-ok');
    const home = join(t, 'home');
    const skill = join(home, '.claude/skills/geo-sleuth/scripts');
    mkdirSync(skill, { recursive: true });
    writeFileSync(join(skill, 'intake.py'), '# simulado\n');
    writeFileSync(join(skill, 'doctor.py'), '# simulado\n');
    escribeExe(join(home, '.local/bin/uv'), '#!/bin/sh\necho "uv-recibio: $*" >> doctor-args.log\nexit 0\n');
    escribeExe(join(t, 'bin/chromium'), '#!/bin/sh\nexit 0\n');
    const carpeta = join(t, 'trabajo');
    // Un «agente» que escribe result.json en su carpeta (como pedirá la app a OpenCode/Claude Code).
    const agenteSimulado = `python3 -c 'import json; json.dump({"place":"Plaza de ejemplo","lat":19.4326,"lon":-99.1332,"radius_m":250,"confidence":"media","level":"zona","reasons":["Rótulo en español"],"resolved":True,"missing":None}, open("result.json","w"))'`;
    const script = scriptGeoSleuth({ carpeta, orden: agenteSimulado });
    const r = await runBash(script, { HOME: home, PATH: `${join(home, '.local/bin')}:${join(t, 'bin')}:/usr/bin:/bin`, TMPDIR: join(t, 'tmp') });
    const m = /@@GEO_JSON_OK:(\/[^\n]+)/.exec(r.out);
    check(r.code === 0 && !!m?.[1] && m[1].trim() === join(carpeta, 'result.json'), 'guion feliz: termina en @@GEO_JSON_OK con la ruta de result.json');
    check(readFileSync(join(carpeta, 'skill-dir.txt'), 'utf8').trim() === join(home, '.claude/skills/geo-sleuth'), 'deja skill-dir.txt con la ruta real de la habilidad');
    const ded = m?.[1] ? parseGeoResultado(readFileSync(m[1].trim(), 'utf8'), 'OpenCode (ejemplo)') : null;
    check(ded?.ok === true && ded.place === 'Plaza de ejemplo' && ded.radiusMeters === 250 && ded.agent === 'OpenCode (ejemplo)', 'result.json escrito y leído de vuelta da una deducción válida');

    // Agente que no deja JSON válido
    const t2 = join(t, 'trabajo2');
    const r2 = await runBash(scriptGeoSleuth({ carpeta: t2, orden: "python3 -c 'open(\"result.json\",\"w\").write(\"no soy json\")'" }), { HOME: home, PATH: `${join(home, '.local/bin')}:${join(t, 'bin')}:/usr/bin:/bin`, TMPDIR: join(t, 'tmp') });
    check(r2.out.includes('@@GEO_SIN_JSON') && !r2.out.includes('@@GEO_JSON_OK'), 'si el agente deja texto roto en result.json: emite @@GEO_SIN_JSON (sin ruta falsa)');
    rmSync(t, { recursive: true, force: true });
  }

  // === 5. Petición y seguridad de la orden ===
  {
    const pedido = textoPedidoGeo('foto.jpg');
    check(pedido.includes('foto.jpg') && pedido.includes('result.json') && pedido.includes('board.py report --merge result.json') && pedido.includes('SKILL.md'), 'el pedido manda seguir SKILL.md, hacer merge con board.py y escribir result.json');
    check(pedido.includes('radius_m') && pedido.includes('--no-rev') && pedido.includes('"resolved": false') && pedido.includes('ESPAÑOL'), 'exige radio honesto, plan B --no-rev, resolved=false sin inventar y textos en español');
    const script = scriptGeoSleuth({ carpeta: '/workspace/geo-sleuth/x', orden: 'opencode run' });
    check(!script.includes('dangerously-skip-permissions') && !script.includes('bypassPermissions'), 'el guion no añade permisos peligrosos ni bypass');
  }

  // === 6. parseGeoResultado tolerante ===
  {
    // Salida típica tras `board.py report --merge result.json` (board.py antepone strings a alternatives y añade board/excluded).
    const fusionado = JSON.stringify({
      place: 'Colonia de ejemplo, centro',
      lat: 19.4326,
      lon: -99.1332,
      radius_m: 300,
      confidence: 'medium',
      level: 'area',
      reasons: ['Se lee «Calle Falsa 123» y las placas tienen formato local', 'La orientación de la calle coincide con las sombras'],
      alternatives: [{ name: 'Otra colonia de ejemplo', why: 'comparte arquitectura pero no el rótulo' }],
      resolved: true,
      missing: null,
      board: { main: { level: 'district', name: 'Centro de ejemplo', share: 0.62, evidence: [] } },
    });
    const d = parseGeoResultado(fusionado, 'Claude Code · Sonnet');
    check(d?.ok === true && d.confidence === 'media' && d.level === 'zona' && d.radiusMeters === 300, 'traduce medium→media y area→zona, y lee radius_m');
    check(d?.alternatives.length === 2 || (d?.alternatives.length === 1 && d.alternatives[0]?.includes('Otra colonia')), 'acepta alternatives como objetos {name, why}');

    // Cuando board.py antepone sus strings a las alternativas del agente:
    const conMerge = JSON.stringify({
      place: 'Colonia de ejemplo', lat: 19.43, lon: -99.13, radius_m: 500, confidence: 'alta', reasons: [],
      alternatives: ['Colonia B (share 25%): falta vista de calle', { name: 'Colonia C', why: 'solo por el clima' }],
      board: { main: { name: 'Colonia A', evidence: [{ clue: 'Rótulo «Panadería de ejemplo»', why: 'coincide en carta de Google' }] } },
    });
    const d2 = parseGeoResultado(conMerge, 'OpenCode');
    check(d2?.alternatives.length === 2 && d2.alternatives[0]!.includes('Colonia B (share 25%)') && d2.alternatives[1] === 'Colonia C: solo por el clima', 'mezcla strings que antepone board.py con objetos del agente sin perder ninguno');
    check(d2?.reasons.length === 1 && d2.reasons[0]!.includes('Rótulo') && d2.reasons[0]!.includes('carta de Google'), 'si faltan reasons usa la evidencia verificada de board.main.evidence');

    // Con valla markdown y prosa alrededor
    const d3 = parseGeoResultado('Aquí está:\n```json\n{"place":"Parque ejemplo","lat":-34.6,"lon":-58.38,"radiusMeters":80,"confidence":"high"}\n```\nListo.', 'OpenCode');
    check(d3?.ok === true && d3.lat === -34.6 && d3.confidence === 'alta' && d3.radiusMeters === 80, 'acepta JSON dentro de valla ```json y radiusMeters en camelCase');

    // Sin radio y confianza baja: radio prudente, no falsa precisión
    const d4 = parseGeoResultado('{"place":"País o región de ejemplo","lat":40.4,"lon":-3.7,"confidence":"low","level":"city"}', 'OpenCode');
    check(d4?.ok === true && d4.confidence === 'baja' && d4.radiusMeters === 25000 && d4.level === 'ciudad', 'sin radio calculado usa un radio prudente según la confianza (baja → 25 km)');

    // Tiers sin confidence global: no baja toda la confianza por el nivel edificio bajo (regla del SKILL.md)
    const d5 = parseGeoResultado('{"place":"Zona ejemplo","lat":40.4,"lon":-3.7,"tiers":{"city":"high","building":"low"}}', 'OpenCode');
    check(d5?.confidence === 'media', 'tiers sin confidence global calculan una confianza media en vez de fallar');

    // resolved=false: aunque traiga lat/lon no pinta un punto inventado
    const d6 = parseGeoResultado('{"place":"","resolved":false,"lat":19.4,"lon":-99.1,"missing":"Sin vistas de calle para separar dos colonias","reasons":["Solo pistas de ciudad"]}', 'Claude Code');
    check(d6 !== null && d6.ok === false && d6.lat === null && d6.lon === null && d6.radiusMeters === 0 && !!d6.missing?.includes('Sin vistas de calle'), 'resolved=false: ok=false, sin lat/lon y conservando qué falta');

    // Coordenadas fuera de rango
    const d7 = parseGeoResultado('{"place":"Error","lat":123,"lon":200,"radius_m":10}', 'X');
    check(d7?.ok === false && d7.lat === null, 'coordenadas fuera de rango (-90..90, -180..180) se rechazan');

    check(parseGeoResultado('esto no es json', 'X') === null, 'texto sin JSON devuelve null (para que haga relevo al siguiente agente)');
  }

  // === 7. Utilidades de vista y pasos ===
  check(formatRadio(300) === '≈ 300 m' && formatRadio(1500) === '≈ 1,5 km' && formatRadio(0) === 'sin radio fijo', 'formatRadio en metros y kilómetros con coma decimal');
  const u = osmUrlDeCoordenadas(19.4326, -99.1332);
  check(u.startsWith('https://www.openstreetmap.org/?mlat=19.432600&mlon=-99.133200#map=16/'), 'osmUrlDeCoordenadas abre OpenStreetMap con marcador en el punto');
  {
    let p = 0;
    p = pasoGeoAvanzado('Descargando uv 0.14.0…', p);
    check(p === 0, 'descargas iniciales en paso 0 (preparación)');
    p = pasoGeoAvanzado('uv run .../intake.py foto.jpg --out-dir intake/', p);
    check(p === 1, 'intake.py lleva al paso 1 (metadatos, OCR, búsqueda inversa)');
    p = pasoGeoAvanzado('Created board.json con board.py', p);
    check(p === 2, 'board.py lleva al paso 2 (tablero de candidatos)');
    p = pasoGeoAvanzado('sun.py facing --lit left --shaded camera', p);
    check(p === 3, 'sun.py / sombras lleva al paso 3 (mapas, sombras o satélite)');
    p = pasoGeoAvanzado('Merged into result.json', p);
    check(p === 4, 'report --merge result.json lleva al paso 4 (conclusión)');
    check(pasoGeoAvanzado('intake.py terminó', p) === 4, 'nunca retrocede el paso mostrado aunque aparezca una línea vieja');
  }

  // === 8. photo-location: las fotos sin GPS ya no se pierden ===
  {
    const sinExif = await itemDesdeExif('file:///ejemplo/sin-exif.jpg', null);
    const sinGps = await itemDesdeExif('file:///ejemplo/captura.png', { DateTime: '2026:05:01 10:00:00' });
    check(sinExif.noGps && sinExif.gps === null && sinExif.uri.endsWith('sin-exif.jpg') && Array.isArray(sinExif.near), 'foto sin EXIF llega con noGps=true y uri intacta (no se descarta)');
    check(sinGps.noGps && !!sinGps.date?.startsWith('2026-05-01') && sinGps.gps === null, 'foto con fecha pero sin GPS: noGps=true y conserva la fecha');
    const conGps = await itemDesdeExif('file:///ejemplo/con-gps.jpg', { GPSLatitude: [19, 25, 57.6], GPSLatitudeRef: 'N', GPSLongitude: [99, 7, 59.5], GPSLongitudeRef: 'W' });
    check(!conGps.noGps && conGps.gps !== null && Math.abs(conGps.gps.lat - 19.4326667) < 0.0001 && conGps.gps.lon < 0, 'foto con GPS en grados/minutos/segundos sigue detectándose como GPS');
  }

  done();
}

main().catch((e) => {
  console.error('Excepción en pruebas geo-sleuth:', e);
  process.exit(1);
});
