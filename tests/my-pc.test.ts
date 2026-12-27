import { modelById } from '@/data/models';
import { MY_PC_MODEL_ID, authorizedLine, pcSteps, publicKeyFrom, sshCommand, sshTarget } from '@/data/my-pc';
import { check, done } from './helpers';

check(modelById(MY_PC_MODEL_ID).cloud?.provider === 'mipc', 'el modelo de Mi PC existe');
check(sshTarget(' ana@192.168.1.5 ') === 'ana@192.168.1.5' && sshTarget('ana@100.64.0.10') === 'ana@100.64.0.10' && sshTarget('ana@mi-pc.tail1234.ts.net') === 'ana@mi-pc.tail1234.ts.net' && sshTarget('ana@equipo; rm -rf /') === null && sshTarget('equipo') === null, 'destino SSH (LAN y Tailscale)');
const cmd = sshCommand('a@b');
check(cmd.includes('-L 127.0.0.1:8808:127.0.0.1:8808 a@b') && cmd.includes('-o ExitOnForwardFailure=yes') && cmd.includes('-o ConnectTimeout=15') && cmd.includes('-o ServerAliveInterval=30') && cmd.includes('-o IdentitiesOnly=yes') && cmd.includes('-N -T') && cmd.includes('StrictHostKeyChecking=ask') && cmd.includes('ForwardAgent=no') && cmd.includes('ssh-keygen -q -t ed25519'), 'túnel con llave propia, solo en 127.0.0.1, con latido y sin terminal');
check(!cmd.includes('StrictHostKeyChecking=no') && !cmd.includes('accept-new') && !cmd.includes('UserKnownHostsFile=/dev/null'), 'la huella del PC nunca se acepta sola');
const pub = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIabc pyrohorns-mipc';
check(publicKeyFrom(`ruido\n${pub}\n`) === pub && publicKeyFrom('nada') === null && publicKeyFrom('ssh-rsa AAAA x') === null, 'saca la llave pública de la salida');
check(authorizedLine(pub) === `restrict,port-forwarding,permitopen="127.0.0.1:8808",command="echo solo tunel" ${pub}`, 'línea restringida: solo el túnel');
const steps = pcSteps(pub, 'ana');
check(steps.length === 6 && steps[0]!.command.includes(authorizedLine(pub)) && steps[2]!.command.includes('AllowUsers ana') && steps[2]!.command.includes('PasswordAuthentication no') && steps[2]!.command.includes('sshd -t'), 'pasos del PC: llave, cerrar SSH con prueba de sintaxis');
check(steps[3]!.command.includes('192.168.1.0/24'), 'cortafuegos LAN por defecto');
const tsSteps = pcSteps(pub, 'ana', 'tailscale');
check(tsSteps.length === 6 && tsSteps[3]!.command.includes('in on tailscale0') && !tsSteps[3]!.command.includes('192.168.1.0/24'), 'cortafuegos Tailscale permite solo la interfaz privada');
check(steps.findIndex((s) => s.title.startsWith('2')) < steps.findIndex((s) => s.title.startsWith('3')), 'comprobar la llave antes de cerrar las contraseñas');
done();
