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

/**
 * Las distribuciones de Linux del PC (pedido del 2026-12-30: un menú como los del Taller, con CachyOS primero). Cada familia
 * instala con su gestor de paquetes; la app va en .deb para la familia apt y en AppImage para las demás (`kubuntu/instalar-app.sh`
 * detecta cuál y elige solo).
 */
export type PcDistro = 'cachyos' | 'arch' | 'ubuntu' | 'debian' | 'fedora' | 'opensuse' | 'windows';
export type PcFamily = 'pacman' | 'apt' | 'dnf' | 'zypper' | 'windows';

export interface PcDistroInfo {
  id: PcDistro;
  label: string;
  hint: string;
  family: PcFamily;
}

export const PC_DISTROS: readonly PcDistroInfo[] = [
  { id: 'cachyos', label: 'CachyOS', hint: 'pacman · la app en AppImage', family: 'pacman' },
  { id: 'arch', label: 'Arch Linux', hint: 'También Manjaro y EndeavourOS · pacman', family: 'pacman' },
  { id: 'ubuntu', label: 'Kubuntu / Ubuntu', hint: 'También Linux Mint y Pop!_OS · apt · paquete .deb', family: 'apt' },
  { id: 'debian', label: 'Debian', hint: 'apt · paquete .deb', family: 'apt' },
  { id: 'fedora', label: 'Fedora', hint: 'dnf · la app en AppImage', family: 'dnf' },
  { id: 'opensuse', label: 'openSUSE', hint: 'Tumbleweed · zypper · la app en AppImage', family: 'zypper' },
  { id: 'windows', label: 'Windows 10 / 11', hint: 'PowerShell · instalador .exe', family: 'windows' },
];

export const DEFAULT_PC_DISTRO: PcDistro = 'cachyos';

export const distroInfo = (id: PcDistro | undefined): PcDistroInfo => PC_DISTROS.find((d) => d.id === id) ?? PC_DISTROS[0]!;

const INSTALL: Record<PcFamily, string> = {
  pacman: 'sudo pacman -S --needed --noconfirm',
  apt: 'sudo apt-get install -y',
  dnf: 'sudo dnf install -y',
  zypper: 'sudo zypper --non-interactive install',
  windows: 'winget install -e --accept-source-agreements --accept-package-agreements --id',
};
/** El servicio de SSH se llama «ssh» en Debian y Ubuntu y «sshd» en las demás. */
const SSH_SERVICE: Record<PcFamily, string> = { pacman: 'sshd', apt: 'ssh', dnf: 'sshd', zypper: 'sshd', windows: 'sshd' };
const SSH_PACKAGE: Record<PcFamily, string> = { pacman: 'openssh', apt: 'openssh-server', dnf: 'openssh-server', zypper: 'openssh', windows: 'OpenSSH.Server' };

/** El instalador de la app (el mismo en todas: detecta la distribución). */
export const PC_APP_INSTALL = 'curl -fsSL https://raw.githubusercontent.com/JoytaHkN/PyroHorns/main/kubuntu/instalar-app.sh | sh';
/** En Windows, desde PowerShell (sin ser administrador): baja el instalador .exe y lo ejecuta. */
export const PC_APP_INSTALL_WINDOWS = 'irm https://raw.githubusercontent.com/JoytaHkN/PyroHorns/main/windows/instalar-app.ps1 | iex';
/** La red de Tailscale (100.64.0.0/10): en Windows, el cortafuegos deja entrar a SSH solo desde ahí. */
const TAILSCALE_RANGE = '100.64.0.0/10';

export interface PcCommands {
  gh: string;
  app: string;
  /** «.deb» (se instala con sudo), «AppImage» (en tu carpeta, sin sudo) o «exe» (instalador de Windows). */
  appKind: 'deb' | 'AppImage' | 'exe';
  openssh: string;
  /** Instalar Tailscale y encenderlo (lo hace también el instalador de la app si falta). */
  tailscale: string;
  /** Solo encenderlo / iniciar sesión, si ya está instalado. */
  tailscaleUp: string;
  /** Ver la IP del PC en el wifi de casa. */
  lanIp: string;
  waydroid: string;
}

/** Los comandos de «Mi PC» para la distribución elegida. */
export function pcCommands(distro: PcDistro = DEFAULT_PC_DISTRO): PcCommands {
  const f = distroInfo(distro).family;
  const install = INSTALL[f];
  const svc = SSH_SERVICE[f];
  if (f === 'windows')
    return {
      gh: `${install} GitHub.cli; $env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User'); gh auth login`,
      app: PC_APP_INSTALL_WINDOWS,
      appKind: 'exe',
      // PowerShell como administrador: el servidor SSH es una función opcional de Windows.
      openssh: "Add-WindowsCapability -Online -Name OpenSSH.Server~~~~0.0.1.0; Set-Service -Name sshd -StartupType Automatic; Start-Service sshd; (Get-Service sshd).Status",
      tailscale: `${install} Tailscale.Tailscale; & "$env:ProgramFiles\\Tailscale\\tailscale.exe" up`,
      tailscaleUp: '& "$env:ProgramFiles\\Tailscale\\tailscale.exe" up',
      lanIp: 'ipconfig',
      waydroid: '',
    };
  return {
    gh: `${install} ${f === 'pacman' ? 'github-cli' : 'gh'} && gh auth login`,
    app: PC_APP_INSTALL,
    appKind: f === 'apt' ? 'deb' : 'AppImage',
    openssh: `${install} ${SSH_PACKAGE[f]} && sudo systemctl enable --now ${svc} && systemctl is-active ${svc}`,
    tailscale:
      f === 'pacman'
        ? `${install} tailscale && sudo systemctl enable --now tailscaled && sudo tailscale up`
        : 'curl -fsSL https://tailscale.com/install.sh | sh && sudo systemctl enable --now tailscaled && sudo tailscale up',
    tailscaleUp: 'sudo tailscale up',
    lanIp: 'ip -br -4 address',
    waydroid:
      f === 'apt'
        ? 'curl -fsSL https://repo.waydro.id | sudo bash && sudo apt-get install -y waydroid && sudo waydroid init'
        : `${install} waydroid && sudo waydroid init && sudo systemctl enable --now waydroid-container`,
  };
}

/** Comandos de preparación en el PC (Ubuntu/Kubuntu/Debian): OpenSSH y Tailscale (sin abrir puertos en el router). */
export const OPENSSH_PC_INSTALL = 'sudo apt-get install -y openssh-server && sudo systemctl enable --now ssh && systemctl is-active ssh';
export const TAILSCALE_PC_INSTALL = 'curl -fsSL https://tailscale.com/install.sh | sh && sudo tailscale up';
export const TAILSCALE_PC_IP = 'tailscale ip -4';
export const TAILSCALE_ANDROID_URL = 'https://tailscale.com/download/android';

/**
 * P064: ver y manejar la pantalla del PC con RustDesk (AGPL-3.0). No se empaqueta nada suyo: se instala la app oficial en el PC y en el
 * teléfono, y PyroHorns solo la abre con `rustdesk://connection/new/<dirección>` (el enlace que entiende su app de Android). Va por la IP de
 * Tailscale con el «acceso directo por IP» (puerto 21118), sin pasar por los servidores públicos de RustDesk.
 */
export const RUSTDESK_PACKAGE = 'com.carriez.flutter_hbb';
export const RUSTDESK_FDROID_URL = `https://f-droid.org/packages/${RUSTDESK_PACKAGE}/`;
export const RUSTDESK_PLAY_URL = `https://play.google.com/store/apps/details?id=${RUSTDESK_PACKAGE}`;
export const RUSTDESK_PORT = 21118;
const RUSTDESK_FLATHUB = 'com.rustdesk.RustDesk';

export interface RustDeskCommands {
  /** Instalar RustDesk en el PC (paquete oficial de Arch, Flathub o winget). */
  install: string;
  /** Si no conecta: dejar entrar el puerto del acceso directo, solo desde Tailscale. */
  firewall: string;
}

export function rustdeskCommands(distro: PcDistro = DEFAULT_PC_DISTRO): RustDeskCommands {
  const f = distroInfo(distro).family;
  const install = INSTALL[f];
  if (f === 'windows')
    return {
      install: `${install} RustDesk.RustDesk`,
      firewall: `New-NetFirewallRule -DisplayName 'RustDesk (Tailscale)' -Direction Inbound -Protocol TCP -LocalPort ${RUSTDESK_PORT} -RemoteAddress ${TAILSCALE_RANGE} -Action Allow`,
    };
  const flatpak = `${install} flatpak && flatpak remote-add --user --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo && flatpak install --user -y flathub ${RUSTDESK_FLATHUB}`;
  return {
    // Arch (y CachyOS) lo trae en su repositorio oficial «extra»; en las demás, el de Flathub (sin sudo para la app).
    install: f === 'pacman' ? `${install} rustdesk` : flatpak,
    firewall:
      f === 'apt' || f === 'pacman'
        ? `sudo ufw allow in on tailscale0 to any port ${RUSTDESK_PORT} proto tcp`
        : `sudo firewall-cmd --permanent --add-rich-rule='rule family="ipv4" source address="${TAILSCALE_RANGE}" port port="${RUSTDESK_PORT}" protocol="tcp" accept' && sudo firewall-cmd --reload`,
  };
}

/** La dirección del PC (IP o nombre) sin usuario ni nada que rompa el enlace; null si no lo parece. */
export function pcHost(text: string | undefined): string | null {
  const host = (text ?? '').trim().split('@').pop() ?? '';
  return /^[a-z0-9][a-z0-9.-]*$/i.test(host) && host.length <= 253 ? host : null;
}

/** La dirección para RustDesk: la escrita a mano o, si no hay, la del paso 3 (primero la de Tailscale). */
export const remoteHost = (manual: string | undefined, targets: Partial<Record<PcNetwork, string>> | undefined): string | null =>
  pcHost(manual) ?? pcHost(targets?.tailscale) ?? pcHost(targets?.lan);

export const rustdeskLink = (host: string) => `rustdesk://connection/new/${host}`;

/** La llave propia de este túnel, dentro del Debian de la app (nunca sale de ahí). */
export const KEY_FILE = '~/.ssh/pyrohorns_mipc';

/**
 * El túnel hacia el motor del PC, con lo que protege la conexión:
 * - solo llave propia (decidido el 2026-12-31, P076): nunca pregunta contraseña; si el PC no tiene la llave, no conecta y lo explica;
 * - el puerto del teléfono solo en 127.0.0.1 y, si no se puede abrir, corta (no queda a medias);
 * - un latido cada 30 s: si el PC cae, el túnel termina en lugar de quedar colgado;
 * - sin terminal ni órdenes en el PC (-N -T);
 * - la huella del PC se confirma la primera vez (no se acepta sola) y si cambia, se rechaza.
 */
export const sshCommand = (target: string) =>
  `command -v ssh >/dev/null || apt-get install -y openssh-client; mkdir -p ~/.ssh && chmod 700 ~/.ssh; ` +
  `[ -f ${KEY_FILE} ] || ssh-keygen -q -t ed25519 -N '' -C pyrohorns-mipc -f ${KEY_FILE}; ` +
  `echo '[PyroHorns] Conectando con el PC solo con la llave de este telefono (no se usa contrasena). Si dice Permission denied, autoriza la llave en el PC: Mi PC, paso 1 del PC (Instalar la llave del telefono).'; ` +
  `ssh -N -T -i ${KEY_FILE} -o IdentitiesOnly=yes -o PreferredAuthentications=publickey -o PasswordAuthentication=no -o KbdInteractiveAuthentication=no ` +
  `-o ExitOnForwardFailure=yes -o ConnectTimeout=15 -o ServerAliveInterval=30 -o ServerAliveCountMax=3 ` +
  `-o StrictHostKeyChecking=ask -o ForwardAgent=no -o ForwardX11=no -L 127.0.0.1:${MY_PC_PORT}:127.0.0.1:${MY_PC_PORT} ${target}; ` +
  SSH_DIAGNOSTICO;

/**
 * Lo que se escribe en la terminal cuando el túnel se corta con error (código 255 de ssh): cada mensaje de ssh tiene una causa distinta
 * y la app no la ve (la conexión corre en la terminal), así que se explican las dos juntas para que se reconozca la suya.
 */
export const SSH_DIAGNOSTICO =
  `rc=$?; [ $rc -eq 0 ] || echo "[PyroHorns] El tunel termino (codigo $rc). Mira la ultima linea de arriba: ` +
  `Connection timed out = el PC esta apagado, suspendido o sin Tailscale; ` +
  `Permission denied = al PC le falta la llave de este telefono (Mi PC, paso 1 del PC) o el usuario no es el del PC (en el PC: whoami); ` +
  `Host key verification failed = la huella del PC cambio, no sigas hasta confirmarla."`;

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
export function pcSteps(publicKey: string, user = 'USUARIO', network: PcNetwork = 'lan', distro: PcDistro = 'ubuntu'): PcStep[] {
  const f = distroInfo(distro).family;
  if (f === 'windows') return windowsSteps(publicKey, user, network);
  const install = INSTALL[f];
  const svc = SSH_SERVICE[f];
  // Debian, Ubuntu y Arch (CachyOS la trae) usan ufw; Fedora y openSUSE traen firewalld.
  const ufw = f === 'apt' || f === 'pacman';
  const ufwOn = f === 'pacman' ? ' && sudo systemctl enable --now ufw' : '';
  const firewall: PcStep =
    network === 'tailscale'
      ? {
          title: '4 · Cortafuegos: solo tu red privada Tailscale entra por SSH',
          note: ufw
            ? 'Permite SSH únicamente dentro de tu red cifrada de Tailscale (sin abrir puertos en el router). Si también quieres entrar por el wifi de casa, añade: sudo ufw allow from 192.168.1.0/24 to any port 22 proto tcp'
            : 'Permite SSH únicamente dentro de tu red cifrada de Tailscale (sin abrir puertos en el router): la interfaz de Tailscale queda en la zona de confianza y SSH sale de la zona normal.',
          command: ufw
            ? `${install} ufw && sudo ufw default deny incoming && sudo ufw allow in on tailscale0 to any port 22 proto tcp && sudo ufw enable${ufwOn}`
            : 'sudo firewall-cmd --permanent --zone=trusted --add-interface=tailscale0 && sudo firewall-cmd --permanent --remove-service=ssh && sudo firewall-cmd --reload',
        }
      : {
          title: '4 · Cortafuegos: solo tu red local entra por SSH',
          note: 'Cambia 192.168.1.0/24 por la red de tu casa (ip -br a). Así nadie fuera de tu wifi puede ni intentarlo.',
          command: ufw
            ? `${install} ufw && sudo ufw default deny incoming && sudo ufw allow from 192.168.1.0/24 to any port 22 proto tcp && sudo ufw enable${ufwOn}`
            : `sudo firewall-cmd --permanent --remove-service=ssh && sudo firewall-cmd --permanent --add-rich-rule='rule family="ipv4" source address="192.168.1.0/24" service name="ssh" accept' && sudo firewall-cmd --reload`,
        };
  // En Debian y Ubuntu fail2ban ya vigila SSH; en las demás hay que encenderlo y leer el registro del sistema (journald).
  const jail = f === 'apt' ? '' : ` && printf '%s\\n' '[sshd]' 'enabled = true' 'backend = systemd' | sudo tee /etc/fail2ban/jail.d/pyrohorns.local >/dev/null && sudo systemctl restart fail2ban`;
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
      note: `Quita las contraseñas, el acceso de root y deja entrar solo a «${user}», con pocos intentos. Antes de aplicarlo, prueba la sintaxis. Debe terminar diciendo «Aplicado»; si no, tu configuración de SSH no lee la carpeta sshd_config.d.`,
      command:
        `printf '%s\n' 'PasswordAuthentication no' 'KbdInteractiveAuthentication no' 'PermitRootLogin no' 'PubkeyAuthentication yes' 'AllowUsers ${user}' 'MaxAuthTries 3' 'LoginGraceTime 20' 'X11Forwarding no' | sudo tee /etc/ssh/sshd_config.d/pyrohorns.conf >/dev/null && sudo sshd -t && sudo systemctl reload ${svc} && sudo sshd -T | grep -qi '^passwordauthentication no' && echo Aplicado`,
    },
    firewall,
    {
      title: '5 · Bloquear a quien insista (opcional)',
      note: 'Fail2ban bloquea unos minutos a quien falle varias veces.',
      command: `${install} fail2ban && sudo systemctl enable --now fail2ban${jail}`,
    },
    {
      title: '6 · Verificar la huella del PC la primera vez',
      note: 'Cuando el teléfono pregunte «Are you sure you want to continue connecting», compara esta huella con la que muestra la terminal antes de decir yes.',
      command: 'ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub',
    },
  ];
}

/**
 * Lo mismo en Windows, en PowerShell **como administrador**. Las cuentas administradoras (las de casi todos los PC de casa) leen
 * las llaves de C:\ProgramData\ssh\administrators_authorized_keys; las líneas de cierre van al principio de sshd_config porque el
 * de Windows termina con un bloque «Match» y lo que se añade al final solo valdría dentro de él. No hay fail2ban.
 */
function windowsSteps(publicKey: string, user: string, network: PcNetwork): PcStep[] {
  const keys = '$env:ProgramData\\ssh\\administrators_authorized_keys';
  const config = '$env:ProgramData\\ssh\\sshd_config';
  const range = network === 'tailscale' ? TAILSCALE_RANGE : '192.168.1.0/24';
  return [
    {
      title: '1 · Instalar la llave del teléfono (solo sirve para el túnel)',
      note: 'En PowerShell como administrador (clic derecho en el menú Inicio → «Terminal (administrador)»). Si tu cuenta de Windows no es administradora, cambia la ruta por $HOME\\.ssh\\authorized_keys y quita la línea de icacls.',
      command: `Add-Content -Path "${keys}" -Value '${authorizedLine(publicKey)}'; icacls "${keys}" /inheritance:r /grant "*S-1-5-32-544:F" /grant "SYSTEM:F"`,
    },
    {
      title: '2 · Comprobar que entra con la llave',
      note: 'Vuelve a la app, toca «Conectar»: ya no debe pedir contraseña. Si la pide, no sigas con el paso 3.',
      command: `Get-Content "${keys}" -Tail 2`,
    },
    {
      title: '3 · Cerrar el servidor SSH del PC (solo después del paso 2)',
      note: `Quita las contraseñas y deja entrar solo a «${user}», con pocos intentos. Prueba la sintaxis antes de reiniciar el servicio; debe terminar diciendo «Aplicado».`,
      command: `$c = Get-Content "${config}"; Set-Content "${config}" (@('PasswordAuthentication no', 'KbdInteractiveAuthentication no', 'PubkeyAuthentication yes', 'AllowUsers ${user}', 'MaxAuthTries 3', 'LoginGraceTime 20') + $c); & "$env:WINDIR\\System32\\OpenSSH\\sshd.exe" -t; if ($?) { Restart-Service sshd; 'Aplicado' }`,
    },
    {
      title: network === 'tailscale' ? '4 · Cortafuegos: solo tu red privada Tailscale entra por SSH' : '4 · Cortafuegos: solo tu red local entra por SSH',
      note:
        network === 'tailscale'
          ? 'La regla de SSH que creó Windows queda limitada a las direcciones de Tailscale (100.64.0.0/10).'
          : 'Cambia 192.168.1.0/24 por la red de tu casa (mira «ipconfig»). Así nadie fuera de tu wifi puede ni intentarlo.',
      command: `Set-NetFirewallRule -Name OpenSSH-Server-In-TCP -RemoteAddress ${range}`,
    },
    {
      title: '5 · Verificar la huella del PC la primera vez',
      note: 'Cuando el teléfono pregunte «Are you sure you want to continue connecting», compara esta huella con la que muestra la terminal antes de decir yes. (En Windows no hay fail2ban; con las contraseñas apagadas no hace falta.)',
      command: 'ssh-keygen -lf "$env:ProgramData\\ssh\\ssh_host_ed25519_key.pub"',
    },
  ];
}

/** «usuario@equipo» sin nada que rompa la orden. */
export const sshTarget = (text: string): string | null => (/^[a-z_][\w.-]*@[a-z0-9][a-z0-9.-]*$/i.test(text.trim()) ? text.trim() : null);
