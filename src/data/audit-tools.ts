/**
 * Auditoría dentro del Taller: herramientas de revisión que se bajan al Debian de la app (versión y huella fijadas, S12-C) y se
 * pueden usar sobre cualquier proyecto. Ninguna viene empaquetada en el APK. Comprobadas el 2026-12-09 en la auditoría de PyroHorns.
 */
export interface AuditTool {
  id: 'trufflehog' | 'trivy' | 'floorplan';
  label: string;
  /** Qué revisa, en una línea. */
  what: string;
  license: string;
  /** Qué envía fuera del teléfono. */
  network: string;
}

export const AUDIT_TOOLS: AuditTool[] = [
  { id: 'trufflehog', label: 'TruffleHog', what: 'Busca claves y contraseñas filtradas en el código y en todo su historial de git.', license: 'AGPL-3.0 (se usa como programa aparte)', network: 'Nada: va sin «verificación», así no prueba las claves que encuentre.' },
  { id: 'trivy', label: 'Trivy', what: 'Busca librerías con fallos de seguridad conocidos, claves y configuraciones peligrosas.', license: 'Apache-2.0', network: 'Solo baja su base de fallos conocidos (no envía tu código).' },
  { id: 'floorplan', label: 'Floorplan', what: 'Dibuja un mapa de cómo se conecta el código y revisa estructura y claves expuestas.', license: 'MIT', network: 'Nada al analizar. Crea una carpeta «floorplan» dentro del proyecto.' },
];

const RELEASES = {
  trufflehog: {
    url: 'https://github.com/trufflesecurity/trufflehog/releases/download/v3.100.1/trufflehog_3.100.1_linux_arm64.tar.gz',
    sha256: '017b4f2124199c164579caff85c07839be1c79f6e5908b0f1dd3bccc775c6452',
    binary: 'trufflehog',
  },
  trivy: {
    url: 'https://github.com/aquasecurity/trivy/releases/download/v0.77.0/trivy_0.77.0_Linux-ARM64.tar.gz',
    sha256: 'fd74c0251b136a68532f1cdbe38c3a52c2da1b4f11b0b81f643babfbc36ca595',
    binary: 'trivy',
  },
} as const;

/** Floorplan se baja de GitHub en un commit fijo: el hash del commit identifica todo su contenido. */
export const FLOORPLAN = { repo: 'https://github.com/haydenschmitty/floorplan.git', commit: '94f81b463b7617e06d873ac71323ce71644c8399' } as const;

const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
/** Sin preguntas: lo que pida una contraseña falla en vez de quedarse esperando. */
const head = `exec 2>&1 </dev/null; export GIT_TERMINAL_PROMPT=0 DEBIAN_FRONTEND=noninteractive; git config --global --replace-all safe.directory '*'; git config --global core.createObject rename`;

function install(id: 'trufflehog' | 'trivy'): string {
  const r = RELEASES[id];
  return (
    `command -v ${id} >/dev/null || { apt-get update && apt-get install -y curl ca-certificates tar && d=$(mktemp -d) && ` +
    `curl -fL --retry 8 -C - -o "$d/p.tgz" ${r.url} && echo "${r.sha256}  $d/p.tgz" | sha256sum -c - && ` +
    `tar -xzf "$d/p.tgz" -C "$d" && install -m 0755 "$d/${r.binary}" /usr/local/bin/${id} && rm -rf "$d"; }`
  );
}

const installFloorplan =
  `{ [ -f /opt/floorplan/skills/floorplan/scripts/scan.mjs ] || { apt-get update && apt-get install -y git nodejs ca-certificates && rm -rf /opt/floorplan && ` +
  `git clone ${FLOORPLAN.repo} /opt/floorplan && git -C /opt/floorplan checkout -q ${FLOORPLAN.commit}; }; command -v node >/dev/null || apt-get install -y nodejs; }`;

/** La orden completa: instala si falta, revisa `path` (ruta dentro de Debian) y deja un resumen. */
export function auditScript(id: AuditTool['id'], path: string): string {
  const p = quote(path);
  const run: Record<AuditTool['id'], string> = {
    trufflehog:
      `${install('trufflehog')} && cd ${p} && { if [ -d .git ]; then mode=git; src="file://$PWD"; else mode=filesystem; src=.; fi; ` +
      `trufflehog $mode "$src" --no-verification --no-update --json 2>/dev/null > /tmp/trufflehog.json; ` +
      `n=$(grep -c DetectorName /tmp/trufflehog.json); echo "Hallazgos: $n"; ` +
      `grep -o '"DetectorName":"[^"]*"\\|"file":"[^"]*"\\|"line":[0-9]*' /tmp/trufflehog.json | head -60; }`,
    trivy:
      `${install('trivy')} && trivy fs --disable-telemetry --skip-version-check --scanners vuln,secret,misconfig --include-dev-deps ${p} 2>&1 | tail -70`,
    floorplan: `${installFloorplan} && node /opt/floorplan/skills/floorplan/scripts/scan.mjs ${p} 2>&1 | head -80`,
  };
  return `${head} && ${run[id]}`;
}
