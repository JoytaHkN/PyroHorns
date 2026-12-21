import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { check, done } from './helpers';

// La mini-app «PyroHorns Voz» y la app principal deben apuntarse la una a la otra; si se renombra algo, esto avisa.
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const mini = read('companion/voz/app/src/main/java/io/github/joytahkn/pyrohorns/voz/VozActivity.java');
const miniManifest = read('companion/voz/app/src/main/AndroidManifest.xml');
const miniGradle = read('companion/voz/app/build.gradle');
const mainManifest = read('modules/pyrohorns-llama/android/src/main/AndroidManifest.xml');
const kotlin = read('modules/pyrohorns-llama/android/src/main/java/expo/modules/pyrohornsllama/PyroHornsVoiceAccess.kt');
const appId = String(JSON.parse(read('app.json')).expo.android.package);
const miniId = /applicationId '([^']+)'/.exec(miniGradle)?.[1];

check(miniId === `${appId}.voz`, 'la mini-app es otro paquete, derivado del principal');
check(mini.includes(`"${appId}"`) && mini.includes('expo.modules.pyrohornsllama.PyroHornsAssistActivity'), 'la mini-app abre la pantalla del orbe de la app principal');
check(/android:name="expo\.modules\.pyrohornsllama\.PyroHornsAssistActivity"[^>]*android:exported="true"/s.test(mainManifest), 'la pantalla del orbe es exportada');
check(miniManifest.includes('android.intent.category.LAUNCHER') && miniManifest.includes('android:label="PyroHorns Voz"'), 'la mini-app tiene icono y nombre');
check(kotlin.includes(`"${miniId}"`) && mainManifest.includes(`<package android:name="${miniId}" />`), 'la app principal la reconoce (paquete y <queries>)');
check(mainManifest.includes('REQUEST_INSTALL_PACKAGES'), 'permiso para instalarla');
check(read('.github/workflows/android.yml').includes('assets/voz/pyrohorns-voz.apk') && read('.github/workflows/release.yml').includes('assets/voz/pyrohorns-voz.apk'), 'las dos CI la empaquetan');
check(read('modules/pyrohorns-llama/expo-module.config.json').includes('PyroHornsVoiceAccessModule'), 'módulo registrado');
done();
