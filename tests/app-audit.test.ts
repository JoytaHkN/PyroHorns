import { apkFindings, dataSeen, rateApps, type ApkInfo, type AppInfo } from '@/lib/app-audit';
import { check, done } from './helpers';

const P = (n: string) => `android.permission.${n}`;
const apps: AppInfo[] = [
  { package: 'a', label: 'Linterna', system: false, targetSdk: 33, requested: 4, granted: [P('CAMERA'), P('INTERNET'), P('ACCESS_FINE_LOCATION'), P('READ_CONTACTS'), P('RECORD_AUDIO')] },
  { package: 'b', label: 'Calculadora', system: false, targetSdk: 35, requested: 0, granted: [] },
  { package: 'c', label: 'Mapas', system: false, targetSdk: 35, requested: 2, granted: [P('ACCESS_COARSE_LOCATION'), P('ACCESS_FINE_LOCATION')] },
];
const rated = rateApps(apps);
check(rated[0]!.app.label === 'Linterna' && rated[0]!.score === 10 && rated[0]!.hasInternet && rated[2]!.score === 0, 'ordena por cuántos datos delicados ve, con tope de 10');
check(rated[1]!.data.join() === 'Ubicación' && dataSeen([P('INTERNET'), P('VIBRATE')]).length === 0, 'la ubicación fina y gruesa cuentan una vez; lo normal no cuenta');
const apk: ApkInfo = {
  package: 'x', label: 'X', version: '1', targetSdk: 28, minSdk: 21, debuggable: true, allowBackup: true, cleartext: true, permissions: [P('READ_SMS'), P('INTERNET')],
  components: [
    { kind: 'activity', name: 'Main', exported: true, permission: '' },
    { kind: 'provider', name: 'Datos', exported: true, permission: '' },
    { kind: 'service', name: 'Interno', exported: false, permission: '' },
    { kind: 'receiver', name: 'Protegido', exported: true, permission: 'x.PERMISO' },
  ],
};
const f = apkFindings(apk);
check(f[0]!.level === 'alto' && f.some((x) => x.text.includes('debuggable')) && f.some((x) => x.text.includes('2 componentes expuestos')) && f.some((x) => x.text.includes('Mensajes SMS')) && f.some((x) => x.text.includes('Android 28')), 'avisos de un APK flojo');
const clean = apkFindings({ ...apk, debuggable: false, allowBackup: false, cleartext: false, targetSdk: 36, permissions: [], components: [] });
check(clean.length === 1 && clean[0]!.level === 'info', 'un APK limpio: solo un aviso informativo, sin prometer seguridad');
done();
