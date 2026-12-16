import { classifyClaudeTask, claudeModelIdFor, resolveCloudApiModel } from '@/lib/claude-router';
import { check, done } from './helpers';

check(classifyClaudeTask('busca qué es una VLAN') === 'haiku', 'investigar y resumir corto va a Haiku');
check(classifyClaudeTask('resume este artículo') === 'haiku', 'resumir corto va a Haiku');
check(classifyClaudeTask('arregla este bug en el archivo app.tsx') === 'sonnet', 'programar va a Sonnet');
check(classifyClaudeTask('¿cómo estás?') === 'sonnet', 'lo normal, sin señales, va a Sonnet (nivel por defecto)');
check(classifyClaudeTask('necesito que rediseñes la arquitectura completa de este sistema, es muy complejo') === 'opus', 'arquitectura compleja va a Opus');
check(classifyClaudeTask('x'.repeat(4500)) === 'opus', 'un pedido muy largo va a Opus');
check(claudeModelIdFor('haiku') === 'anthropic:claude-haiku-5-5' && claudeModelIdFor('opus') === 'anthropic:claude-opus-5-5', 'id del modelo por nivel');
check(resolveCloudApiModel('anthropic', 'auto', 'busca información sobre gatos') === 'claude-haiku-5-5', 'automático se resuelve a un nivel real');
check(resolveCloudApiModel('anthropic', 'claude-opus-5-5', 'busca algo') === 'claude-opus-5-5', 'un nivel fijo elegido a mano no se toca');
check(resolveCloudApiModel('openai', 'auto', 'busca algo') === 'auto', 'el automático es solo de Anthropic; otros proveedores no se tocan');
done();
