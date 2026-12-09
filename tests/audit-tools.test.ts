import { execFileSync } from 'node:child_process';
import { AUDIT_TOOLS, FLOORPLAN, auditScript } from '@/data/audit-tools';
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
  if (tool.id !== 'floorplan') check(script.indexOf('sha256sum -c') > 0 && script.indexOf('sha256sum -c') < script.indexOf('install -m 0755'), `${tool.label}: la huella se comprueba antes de instalar (S12-C)`);
}
check(/^[0-9a-f]{40}$/.test(FLOORPLAN.commit) && auditScript('floorplan', '/x').includes(`checkout -q ${FLOORPLAN.commit}`), 'Floorplan va en un commit fijo');
check(auditScript('trufflehog', '/x').includes('--no-verification'), 'TruffleHog no prueba las claves que encuentra');
done();
