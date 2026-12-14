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
