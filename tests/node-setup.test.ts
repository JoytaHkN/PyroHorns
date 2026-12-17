import { NODE, nodeInstallScript } from '@/data/linux';
import { check, done } from './helpers';

check(NODE.url.includes(`v${NODE.version}/node-v${NODE.version}-linux-arm64.tar.gz`) && /^[0-9a-f]{64}$/.test(NODE.sha256), 'versión y huella fijadas');
const script = nodeInstallScript('/workspace/node.paquete');
check(script.includes('tar -xzf /workspace/node.paquete -C /usr/local --strip-components=1') && script.endsWith('/usr/local/bin/node -v'), 'descomprime en /usr/local y comprueba');
done();
