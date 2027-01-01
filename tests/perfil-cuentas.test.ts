// P097: chips de cuentas de la tarjeta de Perfil.
import { emptyDualStatus } from '@/lib/cuentas-dobles';
import { chipsDeCuentas } from '@/lib/perfil-cuentas';
import { check, done } from './helpers';

check(chipsDeCuentas(null).every((c) => c.estado === 'falta') && chipsDeCuentas(null).length === 5, 'sin mirar, ninguna cuenta se da por conectada');
const st = emptyDualStatus();
st.claude.terminal = 'ok';
st.codex.app = 'falta';
st.codex.terminal = 'falta';
const por = Object.fromEntries(chipsDeCuentas(st).map((c) => [c.id, c.estado]));
check(por.claude === 'ok', 'con sesión en cualquiera de sus dos cuentas, conectada');
check(por.codex === 'falta', 'sin instalar en ninguna, falta');
check(por.opencode === 'no', 'instalado y sin sesión, sin conectar');
done();
