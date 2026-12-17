/** El Linux de la app es Debian, fijado por huella (S12-C): si la descarga no coincide, no se instala. */
export type DistroId = 'debian';

export interface Distro {
  id: DistroId;
  label: string;
  version: string;
  url: string;
  sha256: string;
  megabytes: number;
  hint: string;
}

export const DISTROS: Distro[] = [
  {
    id: 'debian',
    label: 'Debian',
    version: '13 (trixie)',
    url: 'https://raw.githubusercontent.com/debuerreotype/docker-debian-artifacts/657d5664bd8e7d6833fa48225b8110774cc17666/trixie/slim/oci/blobs/rootfs.tar.gz',
    sha256: '48fb00926fe468d83ca04ee6775f36350d17e0f328dfcb03aadb5de0c52ae3f6',
    megabytes: 30,
    hint: 'Primero «apt update», después «apt install».',
  },
];

/** Node.js 24 oficial, puesto en /usr/local al preparar Debian. Versión y huella fijadas (S12-C, nodejs.org, 2026-12-17). */
export const NODE = {
  version: '24.24.0',
  url: 'https://nodejs.org/dist/v24.24.0/node-v24.24.0-linux-arm64.tar.gz',
  sha256: 'b6f6681e3560e4d61ffbcd6686e25640624276f4b6b28015647bbeee0fb9a5a8',
  megabytes: 58,
};

/** Descomprime dentro de Debian el paquete ya comprobado (`archive`, visto desde Linux) y enseña la versión. */
export const nodeInstallScript = (archive: string, prefix = '/usr/local'): string =>
  `mkdir -p ${prefix} && tar -xzf ${archive} -C ${prefix} --strip-components=1 --no-same-owner --exclude='*/CHANGELOG.md' --exclude='*/README.md' --exclude='*/LICENSE' && ${prefix}/bin/node -v`;
