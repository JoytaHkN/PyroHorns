import { isNewer, parseVersion, repoFromUrl } from '@/lib/agent-cli-updates';
import { CLI } from '@/data/agent-clis';
import { check, done } from './helpers';

check(parseVersion('v2.5.1').join('.') === '2.5.1', 'quita el prefijo «v»');
check(parseVersion('rust-v0.175.0').join('.') === '0.175.0', 'quita el prefijo «rust-v»');
check(parseVersion('1.5.27').join('.') === '1.5.27', 'sin prefijo, igual');

check(isNewer('v2.5.1', '2.4.6'), 'una versión mayor es más nueva');
check(!isNewer('v2.4.6', '2.4.6'), 'la misma versión no es más nueva');
check(!isNewer('v2.4.0', '2.4.6'), 'una versión menor no es más nueva');
check(isNewer('rust-v0.175.1', '0.175.0'), 'compara también el último número');

check(repoFromUrl(CLI.codex.url)?.owner === 'openai' && repoFromUrl(CLI.codex.url)?.repo === 'codex', 'repo de codex desde su URL');
check(repoFromUrl(CLI.opencode.url)?.owner === 'anomalyco' && repoFromUrl(CLI.opencode.url)?.repo === 'opencode', 'repo de opencode desde su URL');
check(repoFromUrl(CLI.agy.url)?.owner === 'google-antigravity' && repoFromUrl(CLI.agy.url)?.repo === 'antigravity-cli', 'repo de antigravity desde su URL');
check(repoFromUrl('https://example.com/no/es/github') === null, 'una URL que no es de GitHub no da repo');
done();
