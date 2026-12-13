/**
 * Herramientas de seguridad «típicas de Kali», solo de los repositorios oficiales de Debian (disponibilidad arm64
 * comprobada el 2026-12-08 y, las de PC, el 2026-12-13). En el teléfono, sin root, no funcionan las que necesitan la red o el Wi-Fi
 * directamente (aircrack, capturas, arp-scan…): van aparte, marcadas «para PC», para usarlas en la edición de PC de PyroHorns
 * (Debian/Kubuntu con root real). Para usarlas en sistemas propios o con permiso.
 */
export interface ToolGroup {
  label: string;
  debian: string[];
  /** Solo funciona en un PC con root: en el teléfono se instala pero no se puede usar. */
  pc?: boolean;
}

export const TOOL_GROUPS: ToolGroup[] = [
  { label: 'Redes', debian: ['nmap', 'ncat', 'bind9-dnsutils', 'whois', 'traceroute', 'socat'] },
  { label: 'Web', debian: ['sqlmap', 'dirb', 'gobuster', 'ffuf', 'wfuzz', 'whatweb', 'wafw00f', 'sslscan'] },
  { label: 'Contraseñas', debian: ['hydra', 'john', 'crunch', 'cewl', 'hashid', 'medusa'] },
  { label: 'Reconocimiento', debian: ['dnsrecon', 'dnsenum', 'fierce', 'recon-ng', 'sublist3r'] },
  { label: 'Análisis y forense', debian: ['binwalk', 'foremost', 'steghide', 'libimage-exiftool-perl', 'sleuthkit', 'yara'] },
  { label: 'Defensa', debian: ['lynis', 'chkrootkit', 'rkhunter', 'clamav'] },
  { label: 'Básicas', debian: ['git', 'python3', 'python3-pip', 'openssh-client', 'curl', 'wget', 'tmux', 'nano'] },
  // ---- Para PC: necesitan root real, la tarjeta de red o el hardware ----
  { label: 'Wi-Fi', pc: true, debian: ['aircrack-ng', 'reaver', 'bully', 'pixiewps', 'wifite', 'hcxdumptool', 'hcxtools', 'mdk4', 'cowpatty', 'iw', 'wireless-tools', 'rfkill', 'macchanger'] },
  { label: 'Captura y escaneo de red', pc: true, debian: ['tcpdump', 'tshark', 'arp-scan', 'netdiscover', 'ettercap-text-only', 'bettercap', 'dsniff', 'hping3', 'masscan', 'nbtscan', 'fping', 'tcpflow', 'ngrep', 'p0f', 'zmap', 'ike-scan', 'onesixtyone', 'snmp', 'thc-ipv6'] },
  { label: 'Contraseñas con GPU', pc: true, debian: ['hashcat', 'hashcat-data', 'ophcrack'] },
  { label: 'Forense y recuperación', pc: true, debian: ['autopsy', 'testdisk', 'extundelete', 'scalpel', 'chntpw', 'cryptsetup', 'gdb', 'apktool'] },
  { label: 'Cortafuegos, VPN y anonimato', pc: true, debian: ['iptables', 'nftables', 'ufw', 'fail2ban', 'suricata', 'openvpn', 'wireguard-tools', 'tor', 'proxychains4', 'dnsmasq'] },
  { label: 'Bluetooth', pc: true, debian: ['bluez', 'bluetooth', 'ubertooth'] },
  { label: 'Windows y SMB', pc: true, debian: ['smbclient', 'smbmap', 'python3-impacket', 'netcat-traditional', 'sipvicious', 'sipcalc', 'weevely'] },
];

export const PHONE_GROUPS = TOOL_GROUPS.filter((g) => !g.pc);
export const PC_GROUPS = TOOL_GROUPS.filter((g) => g.pc);

/** La línea que se escribe en la terminal. */
export const installCommand = (packages: string[]) => `apt update && apt install -y ${packages.join(' ')}`;
