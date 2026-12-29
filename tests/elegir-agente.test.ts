import { GUIDES, STEP_LABEL, guideOf } from '@/lib/elegir-agente';
import { check, done } from './helpers';

const ids = GUIDES.map((g) => g.id).sort().join(',');
check(ids === 'agy,claude,cloud,codex,dsh,local,opencode,openrouter', 'cubre todos los agentes del Taller');
check(GUIDES.every((g) => g.steps.at(-1) === 'use'), 'todas terminan en «usarlo»');
check(GUIDES.every((g) => g.steps.every((s) => !!STEP_LABEL[s])), 'cada paso tiene texto');
check(guideOf('opencode').free?.includes('cupos') && guideOf('opencode').free?.includes('proveedor'), 'lo gratis avisa de cupos y proveedor');
check(guideOf('codex').free === null, 'Codex no promete una vía gratis');
check(!guideOf('opencode').steps.includes('login'), 'OpenCode con modelos gratis no pide sesión');
done();
