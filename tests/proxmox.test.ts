import { spawn, spawnSync } from 'node:child_process';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  PVE_TOKEN_COMPLETO,
  cabeceraToken,
  explicarErrorPve,
  nombreSnapshotSugerido,
  normalizarBaseUrl,
  parseNodos,
  parseSalidaPve,
  parseSnapshots,
  parseVms,
  privilegioDeAccion,
  scriptOperacionPve,
  validarConexion,
  validarNombreSnapshot,
  validarTokenId,
} from '@/lib/proxmox';
import {
  crearSnapshotVm,
  encenderOApagarVm,
  guardarTokenProxmox,
  listarVmsProxmox,
  revertirVm,
  snapshotsDeVm,
  borrarTokenProxmox,
} from '@/lib/proxmox-cliente';
import { recentEvents } from '@/lib/diag-log';
import { check, done } from './helpers';

const SECRETO_FALSO = '123e4567-e89b-12d3-a456-426614174000'; // UUID de ejemplo inventado

// Validación y formato
check(normalizarBaseUrl('192.0.2.10') === 'https://192.0.2.10:8006', 'IP pelada → https con puerto 8006');
check(normalizarBaseUrl('https://pve.casa:8006/api2/json') === 'https://pve.casa:8006', 'URL completa con /api2/json se normaliza');
check(normalizarBaseUrl('http://10.0.0.5:8006/') === 'http://10.0.0.5:8006', 'HTTP conservado si se pide');
check(normalizarBaseUrl('') === '', 'vacío se rechaza');
check(validarTokenId(PVE_TOKEN_COMPLETO) && !validarTokenId('sin-arroba'), 'formato de Token ID usuario@reino!token');
check(validarConexion('192.0.2.10', PVE_TOKEN_COMPLETO).ok, 'conexión válida con datos inventados');
check(!validarConexion('', PVE_TOKEN_COMPLETO).ok, 'URL vacía no pasa');
check(validarNombreSnapshot('limpio').ok && validarNombreSnapshot('antes-2026_12').ok, 'nombres de instantánea válidos');
check(!validarNombreSnapshot('mi snap').ok && !validarNombreSnapshot('1malo').ok && !validarNombreSnapshot('ñandú').ok, 'nombres con espacios, inicio en número o tildes se rechazan');
check(/^antes-\d{8}-\d{4}$/.test(nombreSnapshotSugerido('antes', new Date(2026, 11, 31, 15, 30))), 'nombre sugerido con fecha');
check(cabeceraToken(PVE_TOKEN_COMPLETO, SECRETO_FALSO) === `PVEAPIToken=${PVE_TOKEN_COMPLETO}=${SECRETO_FALSO}`, 'cabecera PVEAPIToken correcta');

// Parseo
const vms = parseVms({
  data: [
    { vmid: 102, name: 'objetivo', type: 'qemu', node: 'pve', status: 'stopped', maxmem: 2147483648, mem: 0 },
    { vmid: 9000, name: 'plantilla-debian', type: 'qemu', node: 'pve', status: 'stopped', template: 1 },
    { vmid: 101, name: 'kali', type: 'qemu', node: 'pve', status: 'running', maxmem: 4294967296, mem: 1073741824 },
    { vmid: 200, name: 'ct1', type: 'lxc', node: 'pve', status: 'running' },
  ],
});
check(vms.length === 3 && vms[0]!.vmid === 101 && vms[0]!.encendida && vms[1]!.vmid === 102 && !vms[1]!.encendida && vms[2]!.tipo === 'lxc', 'parseVms filtra plantillas, ordena por vmid y marca encendidas');
check(vms[0]!.maxRamMb === 4096 && vms[0]!.ramMb === 1024, 'RAM convertida de bytes a MB');
const snaps = parseSnapshots({ data: [{ name: 'current', description: 'You are here!' }, { name: 'vieja', snaptime: 1700000000 }, { name: 'limpio', snaptime: 1700003600 }] });
check(snaps.length === 2 && snaps[0]!.nombre === 'limpio' && snaps[1]!.nombre === 'vieja', 'parseSnapshots quita «current» y ordena de más nueva a más antigua');
check(parseNodos({ data: [{ node: 'pve', status: 'online', mem: 8589934592, maxmem: 17179869184 }] })[0]!.maxMemMb === 16384, 'parseNodos convierte memoria');

// Errores explicados
const e403rb = explicarErrorPve(403, 'Permission check failed (/vms/102, need VM.Snapshot.Rollback)', 'rollback', { usuario: 'pyro-lab@pve', rol: 'PyroLab' });
check(e403rb.includes('VM.Snapshot.Rollback') && e403rb.includes('NO da permiso') && e403rb.includes('pveum role modify PyroLab') && e403rb.includes('pyro-lab@pve'), '403 en revertir explica VM.Snapshot.Rollback y da orden exacta');
const e403snap = explicarErrorPve(403, 'Forbidden', 'snapshot', { usuario: 'pyro-lab@pve', rol: 'PyroLab' });
check(e403snap.includes('VM.Snapshot') && !e403snap.includes('VM.Snapshot.Rollback para esta acción'), '403 en 📸 señala VM.Snapshot');
check(explicarErrorPve(401, 'Authentication failure').includes('401') && explicarErrorPve(401, 'x').includes('Token'), '401 explica token inválido');
check(explicarErrorPve(0, 'connect ECONNREFUSED 192.0.2.10:8006').includes('Tailscale') && explicarErrorPve(0, 'ETIMEDOUT').includes('8006'), 'errores de red mencionan Tailscale/Wi-Fi y puerto 8006');
check(explicarErrorPve(0, 'x', 'rollback', { codigo: 'apagado_lento' }).includes('apagado forzado'), 'apagado lento ofrece apagado forzado');
check(privilegioDeAccion('start') === 'VM.PowerMgmt' && privilegioDeAccion('snapshot') === 'VM.Snapshot' && privilegioDeAccion('rollback') === 'VM.Snapshot.Rollback', 'mapa acción → privilegio');

// Seguridad del guion: el token NO viaja en argumentos de procesos (ni en argv de node ni en la línea de comando de bash visible en ps)
const scriptMuestra = scriptOperacionPve({ url: 'https://192.0.2.10:8006', tokenId: PVE_TOKEN_COMPLETO }, SECRETO_FALSO, { tipo: 'listar' });
check(!scriptMuestra.includes(SECRETO_FALSO) && !scriptMuestra.includes(cabeceraToken(PVE_TOKEN_COMPLETO, SECRETO_FALSO)), 'el script de shell NO contiene el secreto en texto plano (va en base64 a fichero 0600)');
check(scriptMuestra.includes('umask 077') && scriptMuestra.includes('trap') && scriptMuestra.includes('PVE_AUTH_FILE='), 'fichero temporal con permisos 0600 y borrado con trap');

// Servidor Proxmox simulado en local + ejecución REAL del guion Node con bash
async function main() {
  const llamadas: string[] = [];
  const estado: Record<number, string> = { 101: 'running', 102: 'stopped' };
  const snapsVm: Record<number, string[]> = { 101: ['limpio'], 102: ['limpio'] };

  const server = http.createServer((req, res) => {
    const auth = String(req.headers.authorization ?? '');
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const u = new URL(req.url ?? '/', 'http://127.0.0.1');
      llamadas.push(`${req.method} ${u.pathname}${u.search}${body ? ' ' + body : ''}`);
      const json = (code: number, obj: unknown) => {
        res.writeHead(code, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(obj));
      };
      if (auth !== `PVEAPIToken=${PVE_TOKEN_COMPLETO}=${SECRETO_FALSO}`) {
        return json(401, { message: 'Authentication failure' });
      }
      if (u.pathname === '/api2/json/cluster/resources') {
        return json(200, {
          data: [
            { vmid: 102, name: 'objetivo', type: 'qemu', node: 'pve', status: estado[102], maxmem: 2147483648, mem: estado[102] === 'running' ? 100000000 : 0 },
            { vmid: 101, name: 'kali', type: 'qemu', node: 'pve', status: estado[101], maxmem: 4294967296, mem: estado[101] === 'running' ? 200000000 : 0 },
          ],
        });
      }
      if (u.pathname === '/api2/json/nodes') {
        return json(200, { data: [{ node: 'pve', status: 'online', mem: 8589934592, maxmem: 17179869184 }] });
      }
      const m = /^\/api2\/json\/nodes\/pve\/(qemu|lxc)\/(\d+)\/(.*)$/.exec(u.pathname);
      if (!m) return json(404, { message: 'Not found' });
      const vmid = Number(m[2]);
      const sub = m[3] ?? '';
      if (sub === 'status/current') return json(200, { data: { status: estado[vmid] } });
      if (sub === 'status/start' && req.method === 'POST') {
        estado[vmid] = 'running';
        return json(200, { data: 'UPID:pve:123' });
      }
      if ((sub === 'status/shutdown' || sub === 'status/stop') && req.method === 'POST') {
        estado[vmid] = 'stopped';
        return json(200, { data: 'UPID:pve:124' });
      }
      if (sub === 'snapshot' && req.method === 'GET') {
        return json(200, { data: [{ name: 'current' }, ...snapsVm[vmid]!.map((s, i) => ({ name: s, snaptime: 1700000000 + i * 100 }))] });
      }
      if (sub === 'snapshot' && req.method === 'POST') {
        const nombre = new URLSearchParams(body).get('snapname') ?? '';
        const vmstate = new URLSearchParams(body).get('vmstate');
        if (vmstate !== '0' || !nombre) return json(400, { message: 'bad vmstate or snapname' });
        if (nombre === 'sinpermiso') return json(403, { message: 'missing ACL permission on /vms/' + vmid + ' (need VM.Snapshot)' });
        snapsVm[vmid]!.push(nombre);
        return json(200, { data: 'UPID:pve:snap' });
      }
      const rb = /^snapshot\/([^/]+)\/rollback$/.exec(sub);
      if (rb && req.method === 'POST') {
        if (estado[vmid] === 'running') return json(500, { message: 'unable to rollback while VM is running' });
        if (!snapsVm[vmid]!.includes(decodeURIComponent(rb[1]!))) return json(404, { message: 'snapshot does not exist' });
        return json(200, { data: 'UPID:pve:rb' });
      }
      return json(404, { message: 'Not found' });
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  const conn = { url: `http://127.0.0.1:${port}`, tokenId: PVE_TOKEN_COMPLETO };

  const runnerReal = (script: string): Promise<string> =>
    new Promise<string>((resolve) => {
      // Asíncrono para que el servidor HTTP local (en este mismo proceso Node) pueda atender las peticiones.
      const child = spawn('bash', ['-c', script], { stdio: ['ignore', 'pipe', 'pipe'] });
      let out = '';
      const timer = setTimeout(() => child.kill('SIGKILL'), 25_000);
      child.stdout.on('data', (d) => { out += String(d); });
      child.stderr.on('data', (d) => { out += String(d); });
      child.on('close', (code) => {
        clearTimeout(timer);
        resolve(`${code ?? 1}\n${out}`);
      });
    });

  try {
    // 1) Guion directo por bash
    const salidaDirecta = await runnerReal(scriptOperacionPve(conn, SECRETO_FALSO, { tipo: 'listar' }));
    const parsed = parseSalidaPve(salidaDirecta);
    check(parsed.ok && parseVms((parsed as { data: { vms: unknown } }).data.vms).length === 2, 'guion Node corre en bash real contra servidor HTTP simulado y parsea VMs');

    // 2) Sin secreto en SecureStore: avisa antes de llamar
    await borrarTokenProxmox();
    const sinToken = await listarVmsProxmox(conn, runnerReal);
    check(!sinToken.ok && !!sinToken.sinToken, 'sin secreto guardado no hace peticiones y pide configurar llave');

    // 3) Con secreto en SecureStore (shim en memoria)
    await guardarTokenProxmox(SECRETO_FALSO);
    const lista = await listarVmsProxmox(conn, runnerReal);
    check(lista.ok && lista.vms.length === 2 && lista.nodos.length === 1, 'listarVmsProxmox con token de SecureStore devuelve VMs y nodo');

    // 4) Snapshots: crear y listar (vmstate=0)
    const cSnap = await crearSnapshotVm(conn, lista.ok ? lista.vms[0]! : { node: 'pve', vmid: 101, tipo: 'qemu', nombre: 'kali' } as never, 'punto1', runnerReal);
    check(cSnap.ok && snapsVm[101]!.includes('punto1'), 'crear snapshot manda vmstate=0 y guarda el nombre');
    const lSnap = await snapshotsDeVm(conn, { node: 'pve', vmid: 101, tipo: 'qemu' }, runnerReal);
    check(lSnap.ok && lSnap.snapshots.length === 2 && !lSnap.snapshots.some((s) => s.nombre === 'current'), 'listar instantáneas omite «current»');

    // 5) Revertir una VM ENCENDIDA: debe apagarla (shutdown), esperar, revertir y volver a encenderla
    llamadas.length = 0;
    estado[101] = 'running';
    const rbOn = await revertirVm(conn, { node: 'pve', vmid: 101, tipo: 'qemu', nombre: 'kali' } as never, 'limpio', { arrancarDespues: true }, runnerReal);
    const orden = llamadas.map((l) => l.split(' ')[1] ?? '').filter((p) => !p.endsWith('/status/current'));
    const iShut = orden.findIndex((p) => p.endsWith('/status/shutdown'));
    const iRoll = orden.findIndex((p) => p.includes('/rollback'));
    const iStart = orden.findIndex((p) => p.endsWith('/status/start'));
    check(rbOn.ok && iShut >= 0 && iShut < iRoll && iRoll < iStart && estado[101] === 'running', `rollback con VM encendida: apaga → revierte → enciende (${orden.join(' | ')})`);

    // 6) Revertir dejándola apagada
    llamadas.length = 0;
    estado[101] = 'running';
    const rbOff = await revertirVm(conn, { node: 'pve', vmid: 101, tipo: 'qemu', nombre: 'kali' } as never, 'limpio', { arrancarDespues: false }, runnerReal);
    check(rbOff.ok && estado[101] === 'stopped' && !llamadas.some((l) => l.includes('/status/start')), 'revertir y dejar apagada no enciende al final');

    // 7) Encender / apagar / apagado forzado
    const apagar = await encenderOApagarVm(conn, { node: 'pve', vmid: 101, tipo: 'qemu', nombre: 'kali' } as never, 'stop', runnerReal);
    check(apagar.ok && estado[101] === 'stopped', 'apagado forzado (status/stop) funciona');
    const encender = await encenderOApagarVm(conn, { node: 'pve', vmid: 101, tipo: 'qemu', nombre: 'kali' } as never, 'start', runnerReal);
    check(encender.ok && estado[101] === 'running', 'encender (status/start) funciona');

    // 8) 403 con privilegio concreto
    const sinPerm = await crearSnapshotVm(conn, { node: 'pve', vmid: 101, tipo: 'qemu', nombre: 'kali' } as never, 'sinpermiso', runnerReal);
    check(!sinPerm.ok && sinPerm.mensaje.includes('VM.Snapshot') && sinPerm.mensaje.includes('403'), '403 real del servidor se traduce al privilegio que falta');

    // 9) Token inválido (401)
    const connMalo = { ...conn };
    const maloScript = scriptOperacionPve(connMalo, 'secreto-incorrecto', { tipo: 'listar' });
    const salida401 = parseSalidaPve(await runnerReal(maloScript));
    check(!salida401.ok && salida401.status === 401, 'servidor responde 401 con token incorrecto');

    // 10) Nunca quedan ficheros temporales con el token ni aparece el token en diag
    const restos = spawnSync('bash', ['-c', 'ls -d /tmp/pyro-pve.* 2>/dev/null | wc -l'], { encoding: 'utf8' });
    check(restos.stdout.trim() === '0', 'la carpeta temporal con el token se borra siempre (trap)');
    check(recentEvents().every((l) => !l.includes(SECRETO_FALSO)), 'ningún evento de diag contiene el secreto');

    await borrarTokenProxmox();
  } finally {
    server.close();
  }
  done();
}

main().catch((e) => {
  console.error('Excepción en pruebas proxmox:', e);
  process.exit(1);
});
