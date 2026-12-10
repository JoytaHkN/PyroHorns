import { contextTokens, modelById } from '@/data/models';
import { skillFits } from '@/lib/skills';
import { check, done } from './helpers';

const qwen = modelById('qwen3-1.7b');
check(contextTokens(qwen, false, true) === 4096 && contextTokens(qwen, false, false) === 8192, 'ligera y amplia');
check(contextTokens(qwen, true, true) === qwen.deepCtx, 'Profundo no se recorta');
check(contextTokens(modelById('mipc:local'), false, true) === 32768, 'la nube no cambia');
check(contextTokens(modelById('phi-3.5-mini'), false, false) === 4096, 'la amplia es la del modelo, no más');
check(skillFits(600, 4096) && !skillFits(4700, 4096) && skillFits(4700, 8192), 'la habilidad larga pide memoria amplia');
done();
