import { PROXY_PROVIDER, opencodeProxyConfig } from '@/lib/opencode-proxy';
import { check, done } from './helpers';

const ok = opencodeProxyConfig('http://192.168.1.10:3001/', 'auto', 'k123');
const json = JSON.parse(ok) as { provider: Record<string, { options: { baseURL: string; apiKey?: string }; models: Record<string, unknown>; npm: string }> };
check(json.provider[PROXY_PROVIDER]!.options.baseURL === 'http://192.168.1.10:3001/v1', 'añade /v1 y quita la barra final');
check(json.provider[PROXY_PROVIDER]!.options.apiKey === 'k123' && 'auto' in json.provider[PROXY_PROVIDER]!.models, 'clave y modelo');
check(json.provider[PROXY_PROVIDER]!.npm === '@ai-sdk/openai-compatible', 'proveedor compatible con OpenAI');
check(!('apiKey' in (JSON.parse(opencodeProxyConfig('https://x.test/v1', 'm', '')) as typeof json).provider[PROXY_PROVIDER]!.options), 'sin clave no pone clave');
check(opencodeProxyConfig('', 'auto', '') === '' && opencodeProxyConfig('http://x', '', '') === '', 'sin dirección o sin modelo no hay configuración');
check(opencodeProxyConfig('ftp://x', 'a', '') === '' && opencodeProxyConfig('http://x', 'a"b', '') === '', 'direcciones y nombres raros se rechazan');
done();
