import { parseMcpConfig, serializeMcpConfig, type McpServer } from '@/lib/mcp-config';
import { check, done } from './helpers';

check(parseMcpConfig('').length === 0, 'archivo vacío: sin servidores');
check(parseMcpConfig('{ esto no es json').length === 0, 'JSON inválido: sin servidores, no lanza');
check(parseMcpConfig('{}').length === 0, 'JSON válido sin mcpServers: sin servidores');

const servers: McpServer[] = [
  { name: 'buscador', command: 'npx', args: ['-y', '@algun/paquete-mcp'], env: { CLAVE: 'valor' } },
  { name: 'sin-args', command: 'mi-servidor', args: [], env: {} },
];
const json = serializeMcpConfig(servers);
const back = parseMcpConfig(json);
check(back.length === 2, 'ida y vuelta: misma cantidad de servidores');
check(back[0]!.name === 'buscador' && back[0]!.command === 'npx' && back[0]!.args.join(',') === '-y,@algun/paquete-mcp' && back[0]!.env.CLAVE === 'valor', 'ida y vuelta: args y env se conservan');
check(back[1]!.args.length === 0 && Object.keys(back[1]!.env).length === 0, 'args y env vacíos no se pierden ni se vuelven null');
check(parseMcpConfig(JSON.stringify({ mcpServers: { x: { command: 'y' } } }))[0]!.args.length === 0, 'servidor sin args/env en el JSON original igual se lee');
done();
