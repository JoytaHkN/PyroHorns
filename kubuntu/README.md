# PyroHorns en Kubuntu (y otros Linux)

Los comandos de cada sistema (CachyOS, Arch, Kubuntu/Ubuntu, Debian, Fedora, openSUSE y Windows 10/11) están en la app: Continuidad → Mi PC → «Tu computador».
En Windows, desde PowerShell: `irm https://raw.githubusercontent.com/JoytaHkN/PyroHorns/main/windows/instalar-app.ps1 | iex` (instalador `.exe` de la última compilación «Escritorio»).

| Quiero | Orden (desde la carpeta del repositorio) |
|---|---|
| Instalar o actualizar la app en el PC (`.deb` en Debian/Ubuntu/Kubuntu; AppImage en CachyOS, Arch, Fedora, openSUSE…) | `sh kubuntu/instalar-app.sh` |
| Que el teléfono use la potencia del PC | abre PyroHorns en el PC, elige un modelo en «Mi PC» y ejecuta `sh kubuntu/conectar.sh` |
| Lo mismo sin abrir la app en el PC | `sh kubuntu/motor.sh modelo.gguf` y después `sh kubuntu/conectar.sh` |
| Probar la app en el teléfono conectado | `sh kubuntu/probar-telefono.sh` |

El `.deb` y el AppImage salen del mismo código que la app del teléfono (flujo «Escritorio» de GitHub Actions) y trae el motor llama.cpp.
El motor de la app y el de `motor.sh` usan el mismo puerto (8808): no abras los dos a la vez.

En el escritorio hay: chat con modelos locales, Mi PC, Notas, Finanzas, Habilidades, Artefactos, Idiomas, Ciberseguridad,
Supervivencia y Ajustes. Faltan por portar las partes que usan piezas de Android (voz, documentos y cuadernos, agenda,
archivos, imágenes, terminal, Taller). Los datos del PC y los del teléfono son independientes.

**Sin probar en un Kubuntu real.**

## Asegurar el SSH del PC (túnel de «Mi PC»)

La app abre el túnel con una llave propia (`~/.ssh/pyrohorns_mipc` dentro de su Debian), solo en 127.0.0.1 del teléfono, con latido cada 30 s y sin terminal en el PC. En «Mi PC → 3 · Cerrar la conexión» la app muestra su llave pública y estos pasos con la llave ya puesta (con tu usuario):

1. **Instalar la llave, restringida a ese túnel** (en `~/.ssh/authorized_keys` del PC):
   `restrict,port-forwarding,permitopen="127.0.0.1:8808",command="echo solo tunel" ssh-ed25519 AAAA… pyrohorns-mipc`
2. **Comprobar** que el túnel entra sin pedir contraseña. No sigas si la pide.
3. **Cerrar sshd** (`/etc/ssh/sshd_config.d/pyrohorns.conf`): `PasswordAuthentication no`, `KbdInteractiveAuthentication no`, `PermitRootLogin no`, `PubkeyAuthentication yes`, `AllowUsers TU_USUARIO`, `MaxAuthTries 3`, `LoginGraceTime 20`, `X11Forwarding no`; luego `sudo sshd -t && sudo systemctl reload ssh`.
4. **Cortafuegos**:
   - Solo wifi de casa: `sudo ufw default deny incoming && sudo ufw allow from 192.168.1.0/24 to any port 22 proto tcp && sudo ufw enable` (ajusta tu red).
   - Desde cualquier red con Tailscale (sin abrir puertos en el router): instala Tailscale en el PC (`curl -fsSL https://tailscale.com/install.sh | sh && sudo tailscale up`, sin `--ssh`), en Android entra con la misma cuenta, usa `usuario@$(tailscale ip -4)` en «Mi PC» y permite solo la interfaz privada: `sudo ufw default deny incoming && sudo ufw allow in on tailscale0 to any port 22 proto tcp && sudo ufw enable`.
5. **Fail2ban** (opcional): `sudo apt-get install -y fail2ban`.
6. **Huella del PC**: `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`; compárala con la que muestra el teléfono la primera vez, antes de contestar «yes».

El motor ya solo escucha en 127.0.0.1:8808 (`--host 127.0.0.1`). Una llave de API en llama-server (`--api-key`) no está aplicada: haría falta que la app la envíe.
