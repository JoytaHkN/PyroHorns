import { execFileSync } from 'node:child_process';
import { LANZADOR_SH } from '../src/data/probador-real-sh';
import {
  avanceRealScript, codigoValido, conectarScript, direccionValida, emparejarScript, informeRealScript, lanzarRealScript, leerAvanceReal, leerEquipos,
  leerInformeReal, leerResultadoAdb, motivoDeSalida, prepararRealScript, turnosDe,
} from '../src/lib/probador-real';
import { check, done } from './helpers';

const tira = (f: () => unknown) => { try { f(); return false; } catch { return true; } };
const sintaxis = (s: string) => { try { execFileSync('bash', ['-n'], { input: s }); return true; } catch { return false; } };

check(direccionValida('192.168.1.45:37215') && !direccionValida('a; reboot') && !direccionValida(''), 'direccionValida');
check(codigoValido('123456') && codigoValido('123 456') && !codigoValido('12345') && !codigoValido('12345a'), 'codigoValido');
check(tira(() => emparejarScript('192.168.1.45:1', '12')) && tira(() => conectarScript('x y')), 'emparejar y conectar validan');
check(turnosDe('ph-nemesis') === 800 && turnosDe('ph-camila') === 450 && turnosDe('anna') === 400, 'turnos por persona');
check(tira(() => lanzarRealScript({ serie: 'x; ls', persona: 'ph-nemesis' })), 'serie con inyección rechazada');
check(tira(() => lanzarRealScript({ serie: '192.168.1.45:5555', persona: 'no-existe' })), 'persona desconocida rechazada');
check(tira(() => lanzarRealScript({ serie: '192.168.1.45:5555', persona: 'ph-nemesis', apk: '/x; rm -rf /' })), 'apk con inyección rechazado');
const s = lanzarRealScript({ serie: '192.168.1.45:5555', persona: 'ph-nemesis', carpeta: '/workspace/probador-real', cuentaEnv: 'CLAUDE_CONFIG_DIR=/root/.pyrohorns/cuentas-terminal/claude' });
check(s.includes('PH_TURNS=800') && s.includes("PH_SERIAL='192.168.1.45:5555'") && s.includes('CLAUDE_CONFIG_DIR='), 'lanzar arma las variables');
check(sintaxis(LANZADOR_SH) && sintaxis(prepararRealScript()) && sintaxis(s) && sintaxis(avanceRealScript()) && sintaxis(informeRealScript()), 'los guiones son bash válido');

const eq = leerEquipos('List of devices attached\n192.168.1.45:40123\tdevice product:a model:Pixel_7 device:b\nR58M\tunauthorized usb:1\n');
check(eq.length === 2 && eq[0]!.wifi && eq[0]!.modelo === 'Pixel 7' && eq[1]!.estado === 'unauthorized', 'leerEquipos');
check(leerResultadoAdb('Successfully paired to 1.2.3.4:5').ok && !leerResultadoAdb('failed to connect').ok, 'leerResultadoAdb');
const av = leerAvanceReal('AVANCE:run=/workspace/x;persona=ph-nemesis;capturas=12;hechos=3;abiertos=5;fin=0;ultima=/workspace/x/1.png');
check(av?.capturas === 12 && av.hechos === 3 && !av.terminado && av.ultima === '/workspace/x/1.png', 'leerAvanceReal');
check(leerAvanceReal('SIN_PRUEBA') === null, 'sin prueba');
check(motivoDeSalida('SIN_DISPOSITIVO') !== null && motivoDeSalida('ARRANCA') === null, 'motivoDeSalida');
check(leerInformeReal('PR_JSON:{"persona":"a","score":7,"hallazgos":[]}\nPR_JSON:{roto').length === 1, 'informe: una línea rota no tira las demás');
done();
