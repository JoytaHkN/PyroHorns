"""Traduce un capítulo del manual (inglés, Markdown) al español con el traductor pequeño sin conexión, conservando el formato.
Uso: python3 -I traducir.py <entrada.md> <salida.md>   (cache de frases en MT_CACHE)"""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from traductor import translate

CACHE_FILE = os.environ.get('MT_CACHE', '/workspace/mt/cache.jsonl')
cache = {}
# Cada frase traducida se guarda al momento (una línea JSON): si el proceso se corta, al repetir no se pierde nada.
if os.path.exists(CACHE_FILE):
    for l in open(CACHE_FILE, encoding='utf-8'):
        try: k, v = json.loads(l); cache[k] = v
        except ValueError: pass
_log = open(CACHE_FILE, 'a', encoding='utf-8')
# Español de Chile: lo que el modelo escribe «de España».
FIX = [(r'\bcoches?\b', lambda m: 'auto' + ('s' if m.group(0).endswith('s') else '')), (r'\bordenador(es)?\b', lambda m: 'computador' + (m.group(1) or '')),
       (r'\bmóvil(es)?\b', lambda m: 'celular' + ('es' if m.group(1) else '')), (r'\bzumo\b', 'jugo'), (r'\bcoge\b', 'toma'), (r'\bcoger\b', 'tomar')]
SENT = re.compile(r'(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚ"“(¿¡])')
INLINE = re.compile(r'(<[^>]+>|\]\([^)]*\)|\*\*|__|`|\*|\[|\]|\|)')
PREFIX = re.compile(r'^(\s*(?:>\s*)*(?:#{1,6}\s+|[*+-]\s+|\d+[.)]\s+)?)')

def fix(t):
    for pat, rep in FIX: t = re.sub(pat, rep, t, flags=re.I)
    return t

def sentence(s):
    if s in cache: return cache[s]
    caps = s.isupper() and len(s) > 3
    out = translate(s.lower().capitalize() if caps else s)
    out = fix(out.upper() if caps else out)
    cache[s] = out
    _log.write(json.dumps([s, out], ensure_ascii=False) + '\n'); _log.flush()
    return out

def text(seg):
    if not re.search(r'[A-Za-z]{2}', seg): return seg
    lead = seg[:len(seg) - len(seg.lstrip())]; trail = seg[len(seg.rstrip()):]
    core = ' '.join(sentence(x.strip()) for x in SENT.split(seg.strip()) if x.strip())
    return lead + core + trail

def line(l):
    if not l.strip() or l.strip() in ('---', '***') or re.fullmatch(r'\|?[\s:|-]+\|?', l): return l
    pre = PREFIX.match(l).group(1)
    return pre + ''.join(p if (i % 2 or p == '') else text(p) for i, p in enumerate(INLINE.split(l[len(pre):])))

# Un enlace «[texto](dirección)»: INLINE separa «[», el texto, «](dirección)»; el texto sí se traduce y la dirección no.
src, dst = sys.argv[1], sys.argv[2]
out = [line(l) for l in open(src, encoding='utf-8').read().split('\n')]
open(dst, 'w', encoding='utf-8').write('\n'.join(out))
