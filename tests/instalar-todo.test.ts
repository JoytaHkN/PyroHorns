import { readFileSync } from 'node:fs';
import { CLI } from '@/data/agent-clis';
import { DICTATION_MODELS } from '@/data/dictation';
import { modelById } from '@/data/models';
import { APP_VOICES } from '@/data/voices';
import { GRAPHIFY_VERSION } from '@/lib/graphify';
import { COPYPARTY_VERSION, FRIGATE, GEO_SLEUTH, GHUNT, planFor, remaining, sizeLabel, STEPS, SYNCTHING, tierRank, TIERS, totalMegabytes } from '@/lib/instalar-todo';
import { check, done } from './helpers';

check(TIERS.map((t) => t.key).join() === 'minimo,basico,vision,intermedio,completo', 'cinco lotes en orden');
check(new Set(STEPS.map((s) => s.id)).size === STEPS.length, 'ids de pasos únicos');
check(STEPS.every((s) => tierRank(s.tier) >= 0), 'todo paso tiene un lote válido');
check(STEPS.filter((s) => s.kind === 'script').every((s) => s.script && s.check), 'todo paso de Linux tiene orden y comprobación');
check(STEPS.filter((s) => s.kind === 'model' || s.kind === 'mmproj').every((s) => !!modelById(s.ref!)), 'los modelos existen en el catálogo');
check(STEPS.filter((s) => s.kind === 'voice').every((s) => APP_VOICES.some((v) => v.id === s.ref)), 'las voces existen');
check(STEPS.filter((s) => s.kind === 'dictation').every((s) => DICTATION_MODELS.some((m) => m.id === s.ref)), 'el dictado existe');

const sizes = TIERS.map((t) => totalMegabytes(planFor(t.key)));
check(sizes.every((n, i) => i === 0 || n >= sizes[i - 1]!), 'cada lote incluye al anterior (tamaños crecientes)');
check(planFor('minimo').map((s) => s.id).join() === 'debian,node,claude,cli-codex,cli-opencode,cli-agy', 'Básico mínimo: Debian, Node y agentes');
check(planFor('basico').some((s) => s.id === 'model-chat') && !planFor('basico').some((s) => s.id === 'model-vision'), 'el estándar trae chat pero no visión');
check(planFor('vision').some((s) => s.id === 'model-vision-mm'), 'con visión trae el complemento');
check(!planFor('completo').some((s) => s.pcOnly) && planFor('completo', 'pc').some((s) => s.id === 'frigate'), 'Frigate solo en el PC');
check(planFor('completo', 'pc').every((s) => s.kind === 'script'), 'el PC solo recibe pasos de Linux');
check(planFor('completo').some((s) => s.id === 'ghunt') && !planFor('intermedio').some((s) => s.id === 'ghunt'), 'GHunt solo en Completo');
check(remaining(planFor('minimo'), new Set(['debian', 'node'])).length === 4, 'lo instalado se salta');
check(sizeLabel(1116) === '1,1 GB' && sizeLabel(219) === '219 MB', 'tamaños legibles');
check(planFor('completo').filter((s) => s.external).every((s) => s.external!.length > 3), 'lo de terceros lo dice');

const pc = readFileSync('kubuntu/instalar-todo.sh', 'utf8');
check(pc.includes(`GRAPHIFY_VERSION=${GRAPHIFY_VERSION}`) && pc.includes(`CODEX_VERSION=${CLI.codex.version}`) && pc.includes(`OPENCODE_VERSION=${CLI.opencode.version}`) && pc.includes(`AGY_VERSION=${CLI.agy.version}`), 'el PC usa las mismas versiones de agentes y Graphify');
check(pc.includes(SYNCTHING.amd64.sha256) && pc.includes(`SYNCTHING_VERSION=${SYNCTHING.version}`) && pc.includes(`COPYPARTY_VERSION=${COPYPARTY_VERSION}`) && pc.includes(`GHUNT_VERSION=${GHUNT.version}`), 'el PC usa las mismas versiones de Syncthing, copyparty y GHunt');
check(pc.includes(GEO_SLEUTH.commit) && pc.includes(FRIGATE.image), 'geo-sleuth y Frigate fijados igual');
check(STEPS.filter((s) => s.kind === 'script').every((s) => s.id.startsWith('cli-') || pc.includes(`s_${s.id.replace(/^fotos-/, 'fotos-')}`) || s.id === 'claude' || s.id === 'debian'), 'cada paso de Linux existe en el script del PC');
done();
