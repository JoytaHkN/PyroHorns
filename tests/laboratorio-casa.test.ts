import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  EJERCICIOS_LAB,
  ENLACES_OFICIALES,
  ETAPAS_LAB,
  LAB_GUIA_ID,
  OBJETIVOS,
  PVE_PRIVILEGIOS,
  PVE_TOKEN_COMPLETO,
  RAM_OPCIONES,
  RED_LAB,
  calcularRam,
  comandoInstalarRegla,
  comandoPruebaEjercicio,
  comandoSesionesFtp,
  comandoSyslogEnObjetivo,
  comandoSyslogEnWazuh,
  nodosDiagrama,
  subpasosDeEtapa,
} from '@/lib/laboratorio-casa';
import { check, done } from './helpers';

// Constantes y red
check(LAB_GUIA_ID === 'laboratorio-casa' && ETAPAS_LAB.length === 6, 'guía de 6 etapas con id propio');
check(ETAPAS_LAB.map((e) => e.corto).join(',') === 'Proxmox,Puente,Kali,Objetivo,Wazuh,Entrenar', 'etapas en el orden aprobado');
check(RED_LAB.puente === 'vmbr1' && RED_LAB.kaliIp === '10.10.0.10' && RED_LAB.objetivoIp === '10.10.0.20' && RED_LAB.wazuhIp === '10.10.0.30', 'IPs fijas del laboratorio aislado');

const nodos = nodosDiagrama('juice');
check(nodos.length === 3 && nodos.every((n) => n.ip.startsWith('10.10.0.') && n.queHace && n.conQuien && n.limite), 'diagrama con 3 nodos y explicación completa');

// Objetivos: licencias y recursos
check(Object.keys(OBJETIVOS).join(',') === 'metasploitable,dvwa,juice', 'los 3 objetivos elegidos');
check(OBJETIVOS.juice.licencia.includes('MIT') && OBJETIVOS.juice.ramGb === 2, 'Juice Shop MIT y 2 GB');
check(OBJETIVOS.metasploitable.ramGb === 1 && OBJETIVOS.dvwa.ramGb === 2, 'RAM de Metasploitable (1 GB) y DVWA (2 GB)');

// Calculadora RAM
const r24video = calcularRam(24, 'video', 'metasploitable');
check(r24video.estado === 'holgado' && r24video.libreGb >= 0 && Math.abs(r24video.partes.reduce((a, p) => a + p.gb, 0) - r24video.ramGb) < 0.01, '24 GB con perfil video caben holgados y las partes suman el total del PC');
check(calcularRam(16, 'video', 'metasploitable').estado === 'justo', '16 GB con Wazuh entero + Kali 4 GB quedan justos (1 GB libre) y se avisa');
const r8video = calcularRam(8, 'video', 'juice');
check(r8video.estado !== 'holgado' && r8video.mensaje.length > 10, '8 GB con todo y Juice Shop avisa de que va justo o no cabe');
const r8ahorro = calcularRam(8, 'ahorro', 'metasploitable');
check(r8ahorro.usadoGb < r8video.usadoGb, 'el perfil ahorro usa menos RAM que el de vídeo');
const r32doble = calcularRam(32, 'doble', 'dvwa');
check(r32doble.estado === 'holgado', '32 GB con perfil dos objetivos caben holgados');
check(RAM_OPCIONES.includes(8) && RAM_OPCIONES.includes(16) && RAM_OPCIONES.includes(32), 'chips de RAM esperados');

// Subpasos
const todosIds = new Set<string>();
for (let n = 1; n <= 6; n++) {
  for (const obj of ['metasploitable', 'dvwa', 'juice'] as const) {
    const subs = subpasosDeEtapa(n, obj);
    check(subs.length > 0, `etapa ${n} (${obj}) tiene subpasos`);
    for (const s of subs) {
      if (todosIds.has(`${obj}:${s.id}`)) check(false, `id duplicado ${s.id}`);
      todosIds.add(`${obj}:${s.id}`);
      for (const c of s.comandos ?? []) {
        if (!c.texto.trim() || /tu_token_secreto_real|sk-[A-Za-z0-9]{20}/.test(c.texto)) check(false, `comando vacío o con token en ${s.id}`);
      }
    }
  }
}
const textoPve = JSON.stringify(subpasosDeEtapa(1, 'metasploitable'));
check(textoPve.includes('VM.Snapshot.Rollback') && textoPve.includes(PVE_TOKEN_COMPLETO) && textoPve.includes('pveum role add'), 'paso 1 explica VM.Snapshot.Rollback y el usuario limitado');
check(PVE_PRIVILEGIOS === 'VM.Audit VM.PowerMgmt VM.Snapshot VM.Snapshot.Rollback', 'privilegios mínimos exactos del rol PyroLab');

// Enlaces oficiales
for (const [k, url] of Object.entries(ENLACES_OFICIALES)) {
  check(url.startsWith('https://') && !url.includes(' '), `enlace oficial ${k} por HTTPS`);
}

// Ejercicios
check(EJERCICIOS_LAB.length === 3 && EJERCICIOS_LAB.every((e, i) => e.id === i + 1 && e.alertas.length >= 1 && e.puntoCiego && e.botonExito), '3 ejercicios completos de defensor');
const idsRegla: number[] = [];
for (const e of EJERCICIOS_LAB) {
  const m = /id="(\d+)"/.exec(e.reglaXml);
  check(!!m, `regla del ejercicio ${e.id} tiene id numérico`);
  if (m) idsRegla.push(Number(m[1]));
  check(e.reglaXml.includes('<rule ') && e.reglaXml.trim().endsWith('</rule>'), `XML de regla bien formado en ejercicio ${e.id}`);
  check(comandoPruebaEjercicio(e.id, 'metasploitable').includes(RED_LAB.objetivoIp), `prueba del ejercicio ${e.id} apunta solo al laboratorio`);
  check(!comandoPruebaEjercicio(e.id, 'metasploitable').includes('8.8.8.8'), 'ningún comando ataca hosts externos');
}
check(new Set(idsRegla).size === 3 && idsRegla.every((id) => id >= 100000 && id <= 109999), 'IDs locales 100xxx sin solaparse');
check(comandoSesionesFtp().includes(RED_LAB.objetivoIp), 'comando extra de FTP apunta al objetivo de laboratorio');

// Verificación REAL de los scripts Python embebidos (sintaxis + idempotencia + XML válido) en carpeta temporal
function extraerPython(cmd: string): string {
  const m = /echo '([A-Za-z0-9+/=]+)' \| base64 -d (?:\| sudo python3 -|> \/tmp\/pyro-lab\.py)/.exec(cmd);
  if (!m) throw new Error('No se encontró bloque base64 de python en: ' + cmd.slice(0, 120));
  return Buffer.from(m[1]!, 'base64').toString('utf8');
}

const tmp = mkdtempSync(join(tmpdir(), 'pyro-lab-test-'));
try {
  // 1) ossec.conf
  const ossecReal = join(tmp, 'ossec.conf');
  writeFileSync(ossecReal, '<ossec_config>\n  <global>\n    <jsonout_output>yes</jsonout_output>\n  </global>\n</ossec_config>\n');
  const pyOssec = extraerPython(comandoSyslogEnWazuh()).replaceAll('/var/ossec/etc/ossec.conf', ossecReal);
  const pyFile = join(tmp, 'ossec.py');
  writeFileSync(pyFile, pyOssec);
  const r1 = spawnSync('python3', [pyFile], { encoding: 'utf8' });
  const r2 = spawnSync('python3', [pyFile], { encoding: 'utf8' });
  check(r1.status === 0 && r2.status === 0, `script syslog en Wazuh corre sin error: ${r1.stderr}`);
  const ossecOut = readFileSync(ossecReal, 'utf8');
  check((ossecOut.match(/<connection>syslog<\/connection>/g) ?? []).length === 1 && ossecOut.includes('<allowed-ips>10.10.0.0/24</allowed-ips>'), 'syslog añadido una sola vez (idempotente) con allowed-ips');
  const xmlCheck1 = spawnSync('python3', ['-c', 'import sys, xml.etree.ElementTree as ET; ET.parse(sys.argv[1]); print("xml-ok")', ossecReal], { encoding: 'utf8' });
  check(xmlCheck1.stdout.includes('xml-ok'), 'ossec.conf resultante es XML válido');

  // 2) rsyslog de objetivo (compatible con Python 2.6: sin f-strings ni sintaxis moderna)
  const rsysReal = join(tmp, 'rsyslog.conf');
  writeFileSync(rsysReal, '# rsyslog de prueba\n*.*;auth,authpriv.none -/var/log/syslog\n');
  const pyRsys = extraerPython(comandoSyslogEnObjetivo()).replaceAll('/etc/rsyslog.conf', rsysReal);
  const rsysPyFile = join(tmp, 'rsys.py');
  writeFileSync(rsysPyFile, pyRsys);
  const rr1 = spawnSync('python3', [rsysPyFile], { encoding: 'utf8' });
  const rr2 = spawnSync('python3', [rsysPyFile], { encoding: 'utf8' });
  const rsysOut = readFileSync(rsysReal, 'utf8');
  check(rr1.status === 0 && rr2.status === 0, `script rsyslog en objetivo corre sin error: ${rr1.stderr}`);
  check((rsysOut.match(/@10\.10\.0\.30:514/g) ?? []).length === 1 && (rsysOut.match(/\$InputRunFileMonitor/g) ?? []).length === 1 && (rsysOut.match(/stat-apache-access/g) ?? []).length === 1, 'rsyslog escribe destino y monitor de apache una sola vez (idempotente)');
  // Python 2 no suele estar en CI: comprobamos al menos que no usa sintaxis exclusiva de Python 3 (f-strings, print función sin import)
  check(!/(?<![A-Za-z0-9_])f["']/.test(pyRsys) && !pyRsys.includes('exist_ok') && !pyRsys.includes('encoding='), 'script de rsyslog compatible con Python 2.6 de Metasploitable 2');

  // 3) local_rules.xml
  const localReal = join(tmp, 'local_rules.xml');
  writeFileSync(localReal, '<group name="local,syslog,">\n  <rule id="100001" level="5">\n    <if_sid>5716</if_sid>\n    <description>Prueba existente</description>\n  </rule>\n</group>\n');
  for (const e of EJERCICIOS_LAB) {
    const id = Number(/id="(\d+)"/.exec(e.reglaXml)![1]);
    const pyRegla = extraerPython(comandoInstalarRegla(e.reglaXml, id)).replaceAll('/var/ossec/etc/rules/local_rules.xml', localReal);
    const regPyFile = join(tmp, `regla-${id}.py`);
    writeFileSync(regPyFile, pyRegla);
    const a = spawnSync('python3', [regPyFile], { encoding: 'utf8' });
    const b = spawnSync('python3', [regPyFile], { encoding: 'utf8' });
    check(a.status === 0 && b.status === 0, `instalador de regla ${id} corre sin error: ${a.stderr}`);
  }
  const localOut = readFileSync(localReal, 'utf8');
  check(localOut.includes('id="100001"'), 'regla previa del usuario conservada');
  check(idsRegla.every((id) => (localOut.match(new RegExp(`id="${id}"`, 'g')) ?? []).length === 1), 'cada regla del laboratorio aparece exactamente una vez tras instalarla dos veces');
  const xmlCheck2 = spawnSync('python3', ['-c', 'import sys, xml.etree.ElementTree as ET; r=ET.parse(sys.argv[1]).getroot(); print(len(list(r.iter("rule"))))', localReal], { encoding: 'utf8' });
  check(xmlCheck2.status === 0 && Number(xmlCheck2.stdout.trim()) === 4, `local_rules.xml final es XML válido con 4 reglas (${xmlCheck2.stdout.trim()} ${xmlCheck2.stderr})`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

done();
