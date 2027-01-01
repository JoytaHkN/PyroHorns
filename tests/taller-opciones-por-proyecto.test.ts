import { check, done } from './helpers';
import { useSettings, workshopOf } from '../src/store/settings';

const st = useSettings.getState();
st.setWorkshop({ agent: 'claude', model: 'm-base' });
st.pinWorkshop('/p/a');
st.pinWorkshop('/p/b');
useSettings.getState().setWorkshop({ agent: 'codex', model: 'm-b' }, '/p/b');
let s = useSettings.getState();
check(workshopOf(s, '/p/a').agent === 'claude' && workshopOf(s, '/p/a').model === 'm-base', 'A conserva su agente');
check(workshopOf(s, '/p/b').agent === 'codex' && workshopOf(s, '/p/b').model === 'm-b', 'B tiene el suyo');
check(s.workshop.agent === 'claude', 'el predeterminado no cambia');
useSettings.getState().pinWorkshop('/p/c');
useSettings.getState().setWorkshop({ agent: 'opencode' });
s = useSettings.getState();
check(workshopOf(s, '/p/c').agent !== 'opencode', 'uno fijado no sigue al predeterminado');
check(workshopOf(s, '/p/sin-fijar').agent === 'opencode', 'uno sin fijar sí');
done();
