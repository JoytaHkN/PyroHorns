// P059: la tarjeta de OpenCode en Inicio de sesión explica de dónde sale la clave (opencode.ai) y la nota de la terminal no nombra
// botones que no son del agente.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CLOUD_COMPANIES } from '@/data/cloud-catalog';
import { check, done } from './helpers';

const src = readFileSync(join(process.cwd(), 'src/app/inicio-sesion.tsx'), 'utf8');

check(src.includes('entra con tu correo en opencode.ai, crea una clave API y pégala aquí'), 'OpenCode: dice cómo conseguir la clave');
check(src.includes('Linking.openURL(OPENCODE_KEY_PAGE)') && src.includes("c.id === 'opencode')?.keyPage"), 'OpenCode: botón que abre la página de claves del catálogo');
check(CLOUD_COMPANIES.find((c) => c.id === 'opencode')?.keyPage === 'https://opencode.ai/auth', 'la página de claves es opencode.ai/auth');
check(!src.includes('botones «Claude» y «Codex» de la terminal'), 'la nota de la terminal ya no nombra los dos botones en todos los agentes');
check(src.includes("service === 'claude' ? '«Claude»' : service === 'codex' ? '«Codex»' : null"), 'cada agente nombra solo su propio botón');

done();
