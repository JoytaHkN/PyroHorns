/** v1 etapa 4: los sistemas que se pueden instalar, fijados por huella (S12-C): si no coincide, no se instalan. */
export type DistroId = 'alpine' | 'debian';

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
    id: 'alpine',
    label: 'Alpine',
    version: '3.25.0',
    url: 'https://dl-cdn.alpinelinux.org/alpine/v3.25/releases/aarch64/alpine-minirootfs-3.25.0-aarch64.tar.gz',
    sha256: 'd5b86450b26f7c28fd3a9384615e5b7054d1fb16addcabd8444478598dfb7672',
    megabytes: 4,
    hint: 'Ligero: instala con «apk add». La app ya no lo usa (todo va en Debian).',
  },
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
