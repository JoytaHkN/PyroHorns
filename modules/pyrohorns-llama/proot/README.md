# proot para Linux dentro de PyroHorns (etapa 4a)

Binarios arm64 de los paquetes oficiales de Termux: proot 5.1.107.104 (GPL-2.0, código: https://github.com/termux/proot),
libtalloc 2.5.0 (LGPL-3.0, https://talloc.samba.org) y libandroid-shmem 0.7 (https://github.com/termux/libandroid-shmem).
SHA-256 de los `.deb`: deecd14c…, 556591f4…, 0da3a24d…

Único cambio: en `libproot.so` y `libtalloc.so` el nombre `libtalloc.so.2` pasó a `libtalloc.so` (Android solo instala `*.so`).
