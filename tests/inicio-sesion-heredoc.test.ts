// Inicio de sesión de Claude: la orden `claude auth login` debe ejecutarse. Antes el «EOF» final del bloque de enrutamiento llevaba
// pegado « && claude auth login…», bash no lo tomaba como cierre y el inicio de sesión nunca corría (aviso «here-document … EOF»).
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loginScript } from '@/lib/inicio-sesion';
import { check, done } from './helpers';

const dir = mkdtempSync(join(tmpdir(), 'login-claude-'));
const marca = join(dir, 'corrio');
writeFileSync(join(dir, 'claude'), `#!/bin/sh\necho "$@" > "${marca}"\nexit 0\n`);
chmodSync(join(dir, 'claude'), 0o755);

// En la app Debian corre como root; en el CI no, así que las rutas fijas de /root (cuenta de la terminal) van a la carpeta de prueba.
for (const slot of ['app', 'terminal'] as const) {
  const r = spawnSync('bash', ['-c', loginScript('claude', slot).replaceAll('/root/', `${dir}/`)], { env: { ...process.env, HOME: dir, PATH: `${dir}:${process.env.PATH}` }, encoding: 'utf8' });
  const salida = `${r.stdout}${r.stderr}`;
  check(!/here-document|wanted/.test(salida), `${slot}: sin aviso de here-document`);
  check(existsSync(marca) && readFileSync(marca, 'utf8').includes('auth login --claudeai'), `${slot}: «claude auth login» se ejecuta`);
  spawnSync('rm', ['-f', marca]);
  check(r.status === 0, `${slot}: termina bien (${r.status})`);
}
check(existsSync(join(dir, '.claude/agents/investigador.md')) && readFileSync(join(dir, '.claude/CLAUDE.md'), 'utf8').includes('PYROHORNS-ROUTING'), 'el enrutamiento sigue quedando escrito');
done();
