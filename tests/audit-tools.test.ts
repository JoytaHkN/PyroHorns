import { execFileSync } from 'node:child_process';
import { AUDIT_TOOLS, FLOORPLAN, LYNIS, VULSCAN, auditScript, validHost } from '@/data/audit-tools';
import { check, done } from './helpers';

for (const tool of AUDIT_TOOLS) {
  const script = auditScript(tool.id, "/workspace/repos/a b's");
  let ok = true;
  try {
    execFileSync('sh', ['-n', '-c', script]);
  } catch {
    ok = false;
  }
  check(ok, `${tool.label}: la orden se puede leer en la shell`);
  if (['trufflehog', 'trivy', 'osv'].includes(tool.id)) check(script.indexOf('sha256sum -c') > 0 && script.indexOf('sha256sum -c') < script.indexOf('install -m 0755'), `${tool.label}: la huella se comprueba antes de instalar (S12-C)`);
}
check(/^[0-9a-f]{40}$/.test(FLOORPLAN.commit) && auditScript('floorplan', '/x').includes(`checkout -q ${FLOORPLAN.commit}`), 'Floorplan va en un commit fijo');
check([LYNIS, VULSCAN].every((x) => /^[0-9a-f]{40}$/.test(x.commit)) && auditScript('lynis', '/x').includes('checkout -q ' + LYNIS.commit) && auditScript('vulscan', 'h').includes('checkout -q ' + VULSCAN.commit), 'Lynis y Vulscan van en un commit fijo');
check(validHost('192.168.1.10') && validHost('mi-equipo.local') && !validHost('a; rm -rf /') && !validHost('') && !validHost('x y'), 'solo direcciones válidas de equipo');
check(auditScript('trufflehog', '/x').includes('--no-verification'), 'TruffleHog no prueba las claves que encuentra');
done();
