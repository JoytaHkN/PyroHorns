/** Simuladores de criptografía: César, hash, Diffie-Hellman, RSA, contraseñas y bits. */
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Pill } from '@/components/premium';
import { T } from '@/components/text';
import { DH_PRIMES, SMALL_PRIMES, bitDiff, caesar, crackCaesar, diffieHellman, humanTime, modPow, passwordStrength, rsaDecrypt, rsaEncrypt, rsaKeys, sha256 } from '@/lib/aprender/simuladores';
import { usePalette } from '@/theme/use-palette';
import { Box, Choice, Field, Meter, Out, Small, Stepper, TONES, useLegible } from './ui';

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function CaesarWidget() {
  const [text, setText] = useState('Nos vemos en la plaza a las ocho');
  const [shift, setShift] = useState(3);
  const [cracked, setCracked] = useState<{ shift: number; text: string } | null>(null);
  const out = caesar(text, shift);
  return (
    <View style={{ gap: 10 }}>
      <Field label="Mensaje" value={text} onChangeText={(t) => { setText(t); setCracked(null); }} />
      <Stepper label="Clave (desplazamiento)" value={shift} min={0} max={25} onChange={(v) => { setShift(v); setCracked(null); }} />
      <Box>
        <T size={11} weight="mono" tone="muted">{ABC}</T>
        <T size={11} weight="mono">{caesar(ABC, shift)}</T>
      </Box>
      <Out label="Cifrado" value={out} tone="secret" mono />
      <Pill small icon="search" label="Romper sin la clave (contar letras)" onPress={() => setCracked(crackCaesar(out))} />
      {cracked ? (
        <Box>
          <Out label="Clave encontrada" value={String(cracked.shift)} tone={cracked.shift === shift ? 'ok' : 'bad'} />
          <T size={13}>{cracked.text}</T>
          <Small>{cracked.shift === shift ? 'Solo contando qué letras se repiten más, sin probar a mano.' : 'Con textos muy cortos el conteo puede fallar: escribe una frase más larga.'}</Small>
        </Box>
      ) : null}
    </View>
  );
}

function HashLines({ hex, other }: { hex: string; other?: string }) {
  const pal = usePalette();
  return (
    <View>
      {[0, 1, 2, 3].map((r) => (
        <View key={r} style={{ flexDirection: 'row' }}>
          {hex.slice(r * 16, r * 16 + 16).split('').map((c, i) => {
            const diff = other && other[r * 16 + i] !== c;
            return (
              <T key={i} size={12} weight="mono" style={{ color: diff ? TONES.bad : pal.text }}>
                {c}
              </T>
            );
          })}
        </View>
      ))}
    </View>
  );
}

export function HashWidget() {
  const [a, setA] = useState('hola');
  const [b, setB] = useState('Hola');
  const ha = useMemo(() => sha256(a), [a]);
  const hb = useMemo(() => sha256(b), [b]);
  const bits = bitDiff(ha, hb);
  return (
    <View style={{ gap: 10 }}>
      <Field label="Texto 1" value={a} onChangeText={setA} />
      <HashLines hex={ha} />
      <Field label="Texto 2 (cambia una letra)" value={b} onChangeText={setB} />
      <HashLines hex={hb} other={ha} />
      <Out label="Bits distintos" value={`${bits} de 256 (${Math.round((bits / 256) * 100)} %)`} tone={a === b ? 'ok' : 'bad'} />
      <Meter value={bits / 256} color={TONES.bad} />
      <Small>En rojo, los caracteres que cambiaron. Es el mismo SHA-256 que usa `sha256sum`.</Small>
    </View>
  );
}

const GEN: Record<number, number> = { 23: 5, 47: 5, 97: 5, 353: 3, 7919: 7 };

export function DhWidget() {
  const [p, setP] = useState(23);
  const [a, setA] = useState(6);
  const [b, setB] = useState(15);
  const [tries, setTries] = useState<{ found: number; n: number } | null>(null);
  const g = GEN[p] ?? 5;
  const fixA = Math.min(a, p - 2);
  const fixB = Math.min(b, p - 2);
  const r = diffieHellman(p, g, fixA, fixB);
  const bruteForce = () => {
    for (let x = 1; x < p; x++) {
      if (modPow(g, x, p) === r.A) {
        setTries({ found: x, n: x });
        return;
      }
    }
  };
  return (
    <View style={{ gap: 10 }}>
      <Choice options={DH_PRIMES.map((x) => ({ key: x, label: `p = ${x}` }))} value={p} onChange={(x) => { setP(x); setTries(null); }} />
      <Stepper label="Secreto de Ana (a)" value={fixA} min={1} max={p - 2} onChange={(v) => { setA(v); setTries(null); }} />
      <Stepper label="Secreto de Beto (b)" value={fixB} min={1} max={p - 2} onChange={(v) => { setB(v); setTries(null); }} />
      <Box>
        <Out label={`Ana envía ${g}^${fixA} mod ${p}`} value={String(r.A)} tone="info" />
        <Out label={`Beto envía ${g}^${fixB} mod ${p}`} value={String(r.B)} tone="info" />
        <Out label="Secreto de Ana" value={String(r.aliceSecret)} tone="ok" />
        <Out label="Secreto de Beto" value={String(r.bobSecret)} tone="ok" />
      </Box>
      <Small>{`Eva ve: p = ${p}, g = ${g}, ${r.A} y ${r.B}. Nunca el secreto.`}</Small>
      <Pill small icon="search" label="Eva prueba todos los números" onPress={bruteForce} />
      {tries ? (
        <Small>{`Eva encontró a = ${tries.found} (o uno equivalente) en ${tries.n} intentos. Con un primo de 2048 bits harían falta más intentos que átomos en el universo.`}</Small>
      ) : null}
    </View>
  );
}

export function RsaWidget() {
  const legible = useLegible();
  const [p, setP] = useState(61);
  const [q, setQ] = useState(53);
  const [m, setM] = useState(65);
  const keys = rsaKeys(p, q);
  const msg = keys ? Math.min(m, keys.n - 1) : m;
  const c = keys ? rsaEncrypt(msg, keys) : 0;
  const back = keys ? rsaDecrypt(c, keys) : 0;
  const opts = SMALL_PRIMES.map((x) => ({ key: x, label: String(x) }));
  return (
    <View style={{ gap: 10 }}>
      <Small>Primo p</Small>
      <Choice options={opts} value={p} onChange={setP} />
      <Small>Primo q</Small>
      <Choice options={opts} value={q} onChange={setQ} />
      {keys ? (
        <>
          <Field label={`Mensaje: un número de 0 a ${keys.n - 1}`} value={String(msg)} keyboardType="number-pad" mono onChangeText={(t) => setM(Math.max(0, Number(t.replace(/\D/g, '')) || 0))} />
          <Box>
            <Out label="n = p × q (público)" value={String(keys.n)} />
            <Out label="φ = (p − 1)(q − 1) (secreto)" value={String(keys.phi)} />
            <Out label="e (público)" value={String(keys.e)} tone="info" />
            <Out label="d (privado)" value={String(keys.d)} tone="secret" />
          </Box>
          <Out label={`Cifrado: ${msg}^${keys.e} mod ${keys.n}`} value={String(c)} tone="secret" />
          <Out label={`Descifrado: ${c}^${keys.d} mod ${keys.n}`} value={String(back)} tone={back === msg ? 'ok' : 'bad'} />
        </>
      ) : (
        <T size={13} style={{ color: legible(TONES.bad) }}>Elige dos primos distintos.</T>
      )}
    </View>
  );
}

export function PasswordWidget() {
  const [pw, setPw] = useState('gato123');
  const [show, setShow] = useState(true);
  const s = passwordStrength(pw);
  const color = s.bits < 36 ? TONES.bad : s.bits < 65 ? '#F5B000' : TONES.ok;
  return (
    <View style={{ gap: 10 }}>
      <Field label="Prueba una contraseña" value={pw} onChangeText={setPw} secureTextEntry={!show} mono />
      <Pressable onPress={() => setShow(!show)} accessibilityRole="button" hitSlop={6}>
        <T size={12} tone="muted">{show ? 'Ocultar' : 'Mostrar'}</T>
      </Pressable>
      <Meter value={Math.min(1, s.bits / 100)} color={color} />
      <Out label="Fuerza" value={s.label} mono={false} />
      <Out label="Caracteres posibles" value={String(s.pool)} />
      <Out label="Bits de entropía" value={String(s.bits)} />
      <Out label="Fuerza bruta a 10 mil millones/s" value={humanTime(s.seconds)} tone={s.bits < 50 ? 'bad' : 'ok'} />
      <Small>Se calcula aquí mismo y no se guarda. Prueba agregar largo en vez de símbolos: «tres gatos azules saltan» contra «G@t0!».</Small>
    </View>
  );
}

export function BinaryWidget() {
  const [n, setN] = useState(187);
  const pal = usePalette();
  const bits = Array.from({ length: 8 }, (_, i) => 7 - i);
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {bits.map((b) => {
          const on = (n >> b) & 1;
          return (
            <Pressable key={b} onPress={() => setN(n ^ (1 << b))} accessibilityRole="button" accessibilityLabel={`Bit de valor ${2 ** b}`} accessibilityState={{ selected: !!on }} style={{ alignItems: 'center', gap: 3 }}>
              <View style={{ width: 34, height: 40, borderRadius: 10, borderWidth: 1, borderColor: on ? pal.ink : pal.line, backgroundColor: on ? pal.surface2 : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                <T size={18} weight="mono" style={{ color: on ? pal.ink : pal.muted }}>{String(on)}</T>
              </View>
              <T size={9} tone="muted">{String(2 ** b)}</T>
            </Pressable>
          );
        })}
      </View>
      <Out label="Decimal" value={String(n)} />
      <Out label="Hexadecimal" value={`0x${n.toString(16).toUpperCase().padStart(2, '0')}`} tone="info" />
      <Out label="Binario" value={n.toString(2).padStart(8, '0').replace(/(.{4})/, '$1 ')} />
      <Small>Toca los bits. Un byte (8 bits) son dos cifras hexadecimales: así se escriben las MAC, como bb:17:…</Small>
    </View>
  );
}
