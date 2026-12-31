import { describirModelo } from '@/lib/model-purpose';
import { check, done } from './helpers';

check(
  describirModelo({ id: 'm', name: 'DeepSeek V4 Pro', providerId: 'opencode-go', modelId: 'deepseek-v4-pro' }, 'opencode') === 'Recomendado para: Planificar · Depurar.',
  'OpenCode Go muestra usos curados por actividad',
);
check(
  describirModelo({ id: 'm', name: 'Beam Contributor', providerId: 'opencode-go', modelId: 'beam-contributor', thinking: true, tools: true, vision: true, context: 1_000_000 }, 'opencode').includes('razonamiento · herramientas · analizar imágenes · contexto largo'),
  'OpenCode muestra las capacidades que sí declara el catálogo',
);
check(
  describirModelo({ id: 'claude-code:opus', name: 'Claude Code · Opus' }, 'claude-code').includes('Planificar'),
  'Claude Code Opus explica su perfil',
);
check(
  describirModelo({ id: 'codex:gpt-5.3-codex', name: 'GPT-5.3-Codex' }, 'codex').includes('programar'),
  'Codex indica que sirve para construir y programar',
);
check(
  describirModelo({ id: 'vendor:model-x', name: 'Model X' }, 'cloud').includes('no publica su especialidad'),
  'un modelo sin perfil conserva una descripción honesta',
);
check(
  describirModelo({ id: 'phone-x', name: 'Modelo local', role: 'Código' }, 'phone').includes('construcción y programación'),
  'los modelos del teléfono usan su rol declarado',
);

done();
