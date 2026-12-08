import { TOOL_GROUPS, installCommand } from '@/data/linux-tools';
import { check, done } from './helpers';

check(TOOL_GROUPS.every((g) => g.debian.length > 0 && g.debian.every((p) => /^[a-z0-9][a-z0-9.+-]*$/.test(p))), 'nombres de paquete limpios');
check(installCommand(['nmap', 'git']) === 'apt update && apt install -y nmap git', 'orden de instalación');
done();
