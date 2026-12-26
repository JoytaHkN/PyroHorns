#!/usr/bin/env python3
"""Junta los capítulos propios de Supervivencia (docs/manual-propio/<id>.md, primera línea «# Título»)
en src/data/manual-propio.json ([{id, title, text}]). Uso: python3 -I scripts/build-manual-propio.py"""
import json, os
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
src = os.path.join(root, 'docs', 'manual-propio')
out = []
for name in sorted(os.listdir(src)):
    if not name.endswith('.md'):
        continue
    raw = open(os.path.join(src, name), encoding='utf-8').read()
    first, _, rest = raw.partition('\n')
    if not first.startswith('# '):
        raise SystemExit(f'{name}: la primera línea debe ser «# Título»')
    out.append({'id': name[:-3], 'title': first[2:].strip(), 'text': rest.strip('\n')})
with open(os.path.join(root, 'src', 'data', 'manual-propio.json'), 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, indent=0)
print(len(out), 'capítulos propios')
