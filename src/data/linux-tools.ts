/**
 * Herramientas de seguridad «típicas de Kali», solo de los repositorios oficiales de Debian y Termux (disponibilidad arm64
 * comprobada el 2026-12-08). Sin root no funcionan las que necesitan la red o el WiFi directamente (aircrack, capturas,
 * arp-scan): se dejan fuera. Para usarlas en sistemas propios o con permiso.
 */
export interface ToolGroup {
  label: string;
  debian: string[];
  termux: string[];
}

export const TOOL_GROUPS: ToolGroup[] = [
  { label: 'Redes', debian: ['nmap', 'ncat', 'bind9-dnsutils', 'whois', 'traceroute', 'socat'], termux: ['nmap', 'netcat-openbsd', 'dnsutils', 'whois', 'traceroute', 'socat'] },
  { label: 'Web', debian: ['sqlmap', 'dirb', 'gobuster', 'ffuf', 'wfuzz', 'whatweb', 'wafw00f', 'sslscan'], termux: ['dirb', 'sslscan', 'testssl.sh', 'httpie'] },
  { label: 'Contraseñas', debian: ['hydra', 'john', 'crunch', 'cewl', 'hashid', 'medusa'], termux: ['crunch'] },
  { label: 'Reconocimiento', debian: ['dnsrecon', 'dnsenum', 'fierce', 'recon-ng', 'sublist3r'], termux: [] },
  { label: 'Análisis y forense', debian: ['binwalk', 'foremost', 'steghide', 'libimage-exiftool-perl', 'sleuthkit', 'yara'], termux: ['binwalk', 'steghide', 'exiftool', 'sleuthkit', 'yara', 'radare2'] },
  { label: 'Defensa', debian: ['lynis', 'chkrootkit', 'rkhunter', 'clamav'], termux: ['clamav'] },
  { label: 'Básicas', debian: ['git', 'python3', 'python3-pip', 'openssh-client', 'curl', 'wget', 'tmux', 'nano'], termux: ['git', 'python', 'openssh', 'curl', 'wget', 'tmux', 'nano'] },
];

/** La línea que se escribe en la terminal. */
export const installCommand = (distro: 'debian' | 'termux', packages: string[]) =>
  distro === 'debian' ? `apt update && apt install -y ${packages.join(' ')}` : `pkg install -y ${packages.join(' ')}`;
