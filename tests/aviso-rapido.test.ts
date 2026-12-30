// Pedido del 2026-12-30: «Copiado» y demás confirmaciones son un aviso rápido que se va solo, sin «Aceptar».
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { noticeMs, QUICK_NOTICE } from '../src/lib/aviso-rapido';

test('las confirmaciones van como aviso rápido; los errores y las preguntas no', () => {
  for (const t of ['Copiado', 'Copiada', 'Guardado', 'Listo', 'Exportado']) assert.ok(QUICK_NOTICE.has(t), t);
  for (const t of ['No se pudo', '¿Borrar?', 'Falta Debian', 'Cerrar sesión']) assert.ok(!QUICK_NOTICE.has(t), t);
});

test('dura lo justo para leerlo, entre 1,8 y 5 segundos', () => {
  assert.equal(noticeMs('Copiado'), 1800);
  const medio = noticeMs('Copiado', 'Pégalo en una terminal del PC.');
  assert.ok(medio > 1800 && medio < 5000);
  assert.equal(noticeMs('Listo', 'x'.repeat(400)), 5000);
});

test('el aviso no tiene botón ni tapa la pantalla, y solo se usa sin botones', () => {
  const dialog = readFileSync('src/components/dialog.tsx', 'utf8');
  assert.ok(dialog.includes('QUICK_NOTICE.has(title) && (!message || message.length <= 80)) return Alert.notice(title, message);'));
  assert.ok(dialog.includes('!options?.onDismiss && QUICK_NOTICE.has(title)'));
  const host = dialog.slice(dialog.indexOf('function NoticeHost('), dialog.indexOf('export function DialogHost('));
  assert.ok(host.includes('pointerEvents="box-none"') && host.includes('setTimeout('));
  assert.ok(!host.includes('<Modal') && !host.includes('Aceptar'));
  // La captura: «Copiar 3-A» en Mi PC.
  assert.ok(readFileSync('src/app/mi-pc.tsx', 'utf8').includes("Alert.notice('Copiado', 'Pégalo en una terminal del PC.')"));
});
