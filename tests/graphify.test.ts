import { GRAPHIFY_COMMAND, graphifyInstallScript } from '@/lib/graphify';
import { check, done } from './helpers';

check(GRAPHIFY_COMMAND === '/graphify .', 'la orden que se manda al chat del agente');
const s = graphifyInstallScript();
check(s.includes('pipx install graphifyy') && s.includes('graphify install'), 'instala con pipx y deja la skill puesta');
check(s.includes('command -v graphify >/dev/null ||'), 'no reinstala si ya está');
done();
