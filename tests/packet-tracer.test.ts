import { deflateSync } from 'node:zlib';
import { decodePacketTracer, describePacketTracer, eaxDecrypt, htmlToText, inflate, twofish, utf8 } from '@/lib/packet-tracer';
import { check, done } from './helpers';

const hex = (u: Uint8Array) => Buffer.from(u).toString('hex');
check(hex(twofish(new Uint8Array(16))(new Uint8Array(16))) === '9f589f5cf6122c32b6bfec2f2ae8c35a', 'Twofish: vector oficial');
const raw = Buffer.from('configuración '.repeat(500) + 'fin ñ 😊');
check([0, 1, 9].every((level) => hex(inflate(deflateSync(raw, { level }), raw.length)) === hex(raw)), 'descomprime como zlib');
check(utf8(raw) === raw.toString('utf8'), 'UTF-8 con tildes y emoji');

// Un archivo antiguo (XOR sobre zlib) hecho aquí.
const xml = '<PACKETTRACER5><NETWORK></NETWORK></PACKETTRACER5>'.padEnd(200, ' ');
const packed = Buffer.concat([Buffer.from([0, 0, 0, xml.length]), deflateSync(Buffer.from(xml))]);
check(decodePacketTracer(new Uint8Array(packed.map((v, i) => v ^ (packed.length - i)))) === xml, 'formato antiguo');
check(eaxDecrypt(new Uint8Array(16), new Uint8Array(16), new Uint8Array(40)) === null, 'etiqueta mala: no se abre');
let threw = false;
try {
  decodePacketTracer(new Uint8Array(64).fill(7));
} catch {
  threw = true;
}
check(threw, 'un archivo cualquiera se rechaza');

const device = (name: string, type: string, ref: string, line: string) =>
  `<DEVICE><ENGINE><TYPE model="x">${type}</TYPE><NAME>${name}</NAME><PORT><IP>10.0.0.1</IP><SUBNET>255.255.255.0</SUBNET></PORT><RUNNINGCONFIG><LINE>!</LINE><LINE>${line}</LINE></RUNNINGCONFIG><SAVE_REF_ID>${ref}</SAVE_REF_ID></ENGINE></DEVICE>`;
const net = (line: string) => `<PACKETTRACER5><NETWORK><DEVICES>${device('R1', 'Router', 'a', line)}${device('SW1', 'Switch', 'b', 'vlan 10')}</DEVICES><LINKS><LINK><CABLE><FROM>a</FROM><PORT>G0/0</PORT><TO>b</TO><PORT>F0/1</PORT></CABLE></LINK></LINKS></NETWORK></PACKETTRACER5>`;
const activity = `<PACKETTRACER5_ACTIVITY>${net('hostname R1')}${net('hostname R1')}${net('ip route RESPUESTA-SECRETA')}<ACTIVITY><INSTRUCTIONS><PAGE translate="true"><![CDATA[<html><head><title>Lab VLAN</title><style>p{}</style></head><body><h1>Objetivo</h1><p>Crear   VLAN &amp; troncal</p><table><tr><td><p>R1</p></td><td><p>G0/0</p></td></tr></table></body></html>]]></PAGE></INSTRUCTIONS></ACTIVITY></PACKETTRACER5_ACTIVITY>`;
const md = describePacketTracer(activity, 'ej.pka');
check(md.startsWith('# Lab VLAN') && md.includes('### Objetivo') && md.includes('Crear VLAN & troncal') && md.includes('R1 | G0/0') && !md.includes('p{}'), 'título y enunciado, con la tabla en una fila');
check(md.includes('- R1 (Router): 10.0.0.1 / 255.255.255.0') && md.includes('- R1 G0/0 ↔ SW1 F0/1') && md.includes('### R1\n```\nhostname R1\n```'), 'equipos, cableado y configuración');
check(!md.includes('RESPUESTA-SECRETA'), 'la red de respuesta de la actividad no se lee');
check(htmlToText('<ul><li>uno</li><li>dos</li></ul>') === '- uno\n\n- dos' || htmlToText('<ul><li>uno</li><li>dos</li></ul>') === '- uno\n- dos', 'listas');
done();
