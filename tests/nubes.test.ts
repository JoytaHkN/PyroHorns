import { RCLONE, connectedClouds, copyScript, joinPath, listScript, loginLink, loginScript, parentPath, parseList, statusScript, safeNotice } from '@/lib/nubes';
import { check, done } from './helpers';

const line = "2026/12/09 21:26:37 NOTICE: If your browser doesn't open automatically go to the following link: http://127.0.0.1:53682/auth?state=hNvoqJ-nyU8JsE27IXkgag";
check(loginLink(line) === 'http://127.0.0.1:53682/auth?state=hNvoqJ-nyU8JsE27IXkgag', 'saca el enlace de la línea real de rclone');
check(loginLink('NOTICE: Waiting for code...') === null && loginLink('http://evil.example/auth?state=1') === null, 'solo el enlace local');
const s = loginScript('drive', false);
check(s.includes(RCLONE.sha256) && s.includes('fuser -k 53682/tcp') && s.includes('config create drive drive >/dev/null') && s.includes('config delete drive'), 'huella fijada, limpia el callback anterior y no deja cuenta a medias');
check(loginScript('drive', true).includes('scope=drive.readonly') && !loginScript('dropbox', true).includes('scope='), 'solo lectura se elige y es de Drive');
check(statusScript().includes("grep -qE '^(token|url)'"), 'conectada solo si hay llave (o la dirección del servidor WebDAV)');
check(connectedClouds('x\nCONECTADA drive\nCONECTADA otra').join() === 'drive', 'lee las cuentas conectadas');
const list = parseList('[{"Name":"b.pdf","IsDir":false,"Size":3},{"Name":"Zeta","IsDir":true,"Size":-1},{"Name":"a.txt","IsDir":false,"Size":1}]');
check(list.map((e) => e.name).join() === 'Zeta,a.txt,b.pdf', 'carpetas primero');
check(joinPath('', 'a') === 'a' && joinPath('a', 'b') === 'a/b' && parentPath('a/b') === 'a' && parentPath('a') === '', 'rutas');
check(listScript('drive', "Mi carpeta/l'ano").includes("'drive:Mi carpeta/l'\\''ano'"), 'las rutas van citadas');
check(copyScript('drive', 'Apuntes/b6.pdf', false).includes("'/workspace/nubes/drive/Apuntes'") && copyScript('drive', 'Apuntes', true).includes("rclone copy 'drive:Apuntes' '/workspace/nubes/drive/Apuntes'"), 'destino del archivo y de la carpeta');
check(safeNotice(line) === "NOTICE: If your browser doesn't open automatically go to the following link: «enlace»" && safeNotice('2026/12/09 token ya29.a0AfH6SMBxxxxxxxxxxxxxxxxxxxxxxxx') === null && !safeNotice('ERROR : x ya29_a0AfH6SMBxxxxxxxxxxxxxxxxxxxxxxxx')!.includes('a0AfH'), 'al registro no van enlaces ni códigos');
done();
