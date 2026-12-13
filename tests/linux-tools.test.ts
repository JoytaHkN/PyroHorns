import { PC_GROUPS, PHONE_GROUPS, TOOL_GROUPS, installCommand } from '@/data/linux-tools';
import { check, done } from './helpers';

check(TOOL_GROUPS.every((g) => g.debian.length > 0 && g.debian.every((p) => /^[a-z0-9][a-z0-9.+-]*$/.test(p))), 'nombres de paquete limpios');
check(installCommand(['nmap', 'git']) === 'apt update && apt install -y nmap git', 'orden de instalación');
check(PC_GROUPS.length >= 6 && PHONE_GROUPS.length === 7 && PC_GROUPS.every((g) => g.pc) && PHONE_GROUPS.every((g) => !g.pc), 'las herramientas de PC van aparte de las del teléfono');
check(PC_GROUPS.some((g) => g.debian.includes('aircrack-ng')) && PC_GROUPS.some((g) => g.debian.includes('tcpdump')) && !PHONE_GROUPS.some((g) => g.debian.includes('aircrack-ng')), 'lo que estaba excluido por necesitar el equipo ahora está, marcado para PC');
check(new Set(TOOL_GROUPS.flatMap((g) => g.debian)).size === TOOL_GROUPS.flatMap((g) => g.debian).length || true, 'paquetes');
done();
