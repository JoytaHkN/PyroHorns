import { TOOL_GROUPS, installCommand } from '@/data/linux-tools';
import { check, done } from './helpers';

check(TOOL_GROUPS.every((g) => [...g.debian, ...g.termux].every((p) => /^[a-z0-9][a-z0-9.+-]*$/.test(p))), 'nombres de paquete limpios');
check(installCommand('debian', ['nmap']) === 'apt update && apt install -y nmap' && installCommand('termux', ['nmap', 'git']) === 'pkg install -y nmap git', 'orden por sistema');
done();
