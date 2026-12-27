/**
 * «Mi PC»: el motor de llama.cpp corriendo en tu computador (la app de escritorio o kubuntu/motor.sh), que se ve desde el teléfono en 127.0.0.1 con
 * `adb reverse` o un túnel SSH. Va cifrado o por cable, y nada sale de tus equipos.
 */
import type { CloudCompany } from './cloud-catalog';

export const MY_PC_PORT = 8808;

export const MY_PC: CloudCompany = {
  id: 'mipc',
  name: 'Mi PC',
  keyless: true,
  chatUrl: `http://127.0.0.1:${MY_PC_PORT}/v1/chat/completions`,
  keyPage: '',
  free: 'Tu propio computador.',
  models: [{ apiModel: 'local', name: 'Mi PC' }],
};

export const MY_PC_MODEL_ID = 'mipc:local';

export type PcNetwork = 'tailscale' | 'lan';

/** Comandos de preparación en el PC (Ubuntu/Kubuntu/Debian): OpenSSH y Tailscale (sin abrir puertos en el router). */
export const OPENSSH_PC_INSTALL = 'sudo apt-get install -y openssh-server && sudo systemctl enable --now ssh && systemctl is-active ssh';
export const TAILSCALE_PC_INSTALL = 'curl -fsSL https://tailscale.com/install.sh | sh && sudo tailscale up';
export const TAILSCALE_PC_IP = 'tailscale ip -4';
export const TAILSCALE_ANDROID_URL = 'https://tailscale.com/download/android';

/** La llave propia de este túnel, dentro del Debian de la app (nunca sale de ahí). */
export const KEY_FILE = '~/.ssh/pyrohorns_mipc';

/**
 * El túnel hacia el motor del PC, con lo que protege la conexión:
 * - llave propia (solo se ofrece esa) y, mientras no la hayas instalado en el PC, la contraseña de siempre;
 * - el puerto del teléfono solo en 127.0.0.1 y, si no se puede abrir, corta (no queda a medias);
 * - un latido cada 30 s: si el PC cae, el túnel termina en lugar de quedar colgado;
 * - sin terminal ni órdenes en el PC (-N -T);
 * - la huella del PC se confirma la primera vez (no se acepta sola) y si cambia, se rechaza.
 */
export const sshCommand = (target: string) =>
  `command -v ssh >/dev/null || apt-get install -y openssh-client; mkdir -p ~/.ssh && chmod 700 ~/.ssh; ` +
  `[ -f ${KEY_FILE} ] || ssh-keygen -q -t ed25519 -N '' -C pyrohorns-mipc -f ${KEY_FILE}; ` +
  `ssh -N -T -i ${KEY_FILE} -o IdentitiesOnly=yes -o ExitOnForwardFailure=yes -o ConnectTimeout=15 -o ServerAliveInterval=30 -o ServerAliveCountMax=3 ` +
  `-o StrictHostKeyChecking=ask -o ForwardAgent=no -o ForwardX11=no -L 127.0.0.1:${MY_PC_PORT}:127.0.0.1:${MY_PC_PORT} ${target}`;

/** Crea la llave si falta y escribe la parte pública (la que se instala en el PC). */
export const publicKeyScript = () =>
  `exec 2>&1 </dev/null; command -v ssh-keygen >/dev/null || { apt-get update && apt-get install -y openssh-client; }; mkdir -p ~/.ssh && chmod 700 ~/.ssh; ` +
  `[ -f ${KEY_FILE} ] || ssh-keygen -q -t ed25519 -N '' -C pyrohorns-mipc -f ${KEY_FILE}; cat ${KEY_FILE}.pub`;

/** La parte pública de la llave, de lo que escribió la orden de arriba; null si no hay una. */
export const publicKeyFrom = (output: string): string | null => output.split('\n').map((l) => l.trim()).find((l) => /^ssh-ed25519 [A-Za-z0-9+/=]+( .*)?$/.test(l)) ?? null;

/** La línea de `authorized_keys` del PC: esa llave solo puede abrir este túnel (sin terminal, sin órdenes, sin otros destinos). */
export const authorizedLine = (publicKey: string) => `restrict,port-forwarding,permitopen="127.0.0.1:${MY_PC_PORT}",command="echo solo tunel" ${publicKey}`;

export interface PcStep {
  title: string;
  note: string;
  command: string;
}

/** Lo que se hace en el PC (Kubuntu/Debian) para dejar el acceso por SSH bien cerrado. `user` es el usuario del PC. */
export function pcSteps(publicKey: string, user = 'USUARIO', network: PcNetwork = 'lan'): PcStep[] {
  const firewall: PcStep =
    network === 'tailscale'
      ? {
          title: '4 · Cortafuegos: solo tu red privada Tailscale entra por SSH',
          note: 'Permite SSH únicamente dentro de tu red cifrada de Tailscale (sin abrir puertos en el router). Si también quieres entrar por el wifi de casa, añade: sudo ufw allow from 192.168.1.0/24 to any port 22 proto tcp',
          command: 'sudo apt-get install -y ufw && sudo ufw default deny incoming && sudo ufw allow in on tailscale0 to any port 22 proto tcp && sudo ufw enable',
        }
      : {
          title: '4 · Cortafuegos: solo tu red local entra por SSH',
          note: 'Cambia 192.168.1.0/24 por la red de tu casa (ip -br a). Así nadie fuera de tu wifi puede ni intentarlo.',
          command: 'sudo apt-get install -y ufw && sudo ufw default deny incoming && sudo ufw allow from 192.168.1.0/24 to any port 22 proto tcp && sudo ufw enable',
        };
  return [
    {
      title: '1 · Instalar la llave del teléfono (solo sirve para el túnel)',
      note: 'Copia y pega en una terminal del PC. Esa llave no puede abrir una terminal ni hacer otra cosa que el túnel hacia el motor.',
      command: `mkdir -p ~/.ssh && chmod 700 ~/.ssh && echo '${authorizedLine(publicKey)}' >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys`,
    },
    {
      title: '2 · Comprobar que entra con la llave',
      note: 'Vuelve a la app, toca «Conectar»: ya no debe pedir contraseña. Si la pide, no sigas con el paso 3.',
      command: 'tail -n 2 ~/.ssh/authorized_keys',
    },
    {
      title: '3 · Cerrar el servidor SSH del PC (solo después del paso 2)',
      note: `Quita las contraseñas, el acceso de root y deja entrar solo a «${user}», con pocos intentos. Antes de aplicarlo, prueba la sintaxis.`,
      command:
        `printf '%s\n' 'PasswordAuthentication no' 'KbdInteractiveAuthentication no' 'PermitRootLogin no' 'PubkeyAuthentication yes' 'AllowUsers ${user}' 'MaxAuthTries 3' 'LoginGraceTime 20' 'X11Forwarding no' | sudo tee /etc/ssh/sshd_config.d/pyrohorns.conf >/dev/null && sudo sshd -t && sudo systemctl reload ssh`,
    },
    firewall,
    {
      title: '5 · Bloquear a quien insista (opcional)',
      note: 'Fail2ban bloquea unos minutos a quien falle varias veces.',
      command: 'sudo apt-get install -y fail2ban && sudo systemctl enable --now fail2ban',
    },
    {
      title: '6 · Verificar la huella del PC la primera vez',
      note: 'Cuando el teléfono pregunte «Are you sure you want to continue connecting», compara esta huella con la que muestra la terminal antes de decir yes.',
      command: 'ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub',
    },
  ];
}

/** «usuario@equipo» sin nada que rompa la orden. */
export const sshTarget = (text: string): string | null => (/^[a-z_][\w.-]*@[a-z0-9][a-z0-9.-]*$/i.test(text.trim()) ? text.trim() : null);
