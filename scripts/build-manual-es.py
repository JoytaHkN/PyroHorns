#!/usr/bin/env python3
"""Junta docs/manual-es/<id>.md en src/data/manual-es.json ({id: texto}). Uso: python3 -I scripts/build-manual-es.py"""
import json, os
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
src = os.path.join(root, 'docs', 'manual-es')
out = {}
for name in sorted(os.listdir(src)):
    if name.endswith('.md'):
        out[name[:-3]] = open(os.path.join(src, name), encoding='utf-8').read().rstrip('\n')
with open(os.path.join(root, 'src', 'data', 'manual-es.json'), 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, indent=0)
print(len(out), 'capítulos')
