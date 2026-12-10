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

export const sshCommand = (target: string) => `command -v ssh >/dev/null || apt-get install -y openssh-client; ssh -N -L ${MY_PC_PORT}:127.0.0.1:${MY_PC_PORT} ${target}`;

/** «usuario@equipo» sin nada que rompa la orden. */
export const sshTarget = (text: string): string | null => (/^[a-z_][\w.-]*@[a-z0-9][a-z0-9.-]*$/i.test(text.trim()) ? text.trim() : null);
