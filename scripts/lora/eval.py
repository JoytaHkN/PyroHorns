"""
P95-b — Medir el modelo base y el adaptado con las MISMAS frases que no se usaron para entrenar:
  · holdout.jsonl: las 20 órdenes de validación (tests/data/ordenes-validacion.tsv), con su etiqueta.
  · val.jsonl: la validación interna del conjunto (10 %).
Criterio (fijado antes de medir, 2026-12-05): éxito si los errores bajan más de un 70 % respecto al modelo base.

Uso en Kaggle:  !python eval.py --data /kaggle/input/pyrohorns-lora --model LiquidAI/LFM3-1.7B --name base
                !python eval.py --data /kaggle/input/pyrohorns-lora --model /kaggle/working/merged --name lora
"""
import argparse
import json
import os
import re
import unicodedata

import torch
from transformers import AutoModelForCausalLM, AutoTokenizer


def fold(s):
    s = unicodedata.normalize("NFD", s or "")
    return re.sub(r"[^\w ]", " ", "".join(c for c in s if unicodedata.category(c) != "Mn").lower()).strip()


def block(text):
    """Campos del primer bloque ```accion (o None si no hay)."""
    m = re.search(r"```(?:accion|action)?\s*\n(.*?)(```|$)", text, re.S)
    if not m or "tipo" not in m.group(1):
        return None
    fields = {}
    for line in m.group(1).splitlines():
        k, _, v = line.partition(":")
        if v:
            fields[fold(k)] = v.strip()
    return fields


def same(expected, got):
    """Misma acción: tipo y datos clave (título y nombre se comparan sin tildes y por inclusión)."""
    if expected is None:
        return got is None
    if got is None or fold(got.get("tipo")) != fold(expected.get("tipo")):
        return False
    t = fold(expected.get("tipo"))
    if t == "alarma":
        return got.get("hora") == expected.get("hora")
    if t == "evento":
        title = fold(expected.get("titulo"))
        return got.get("inicio") == expected.get("inicio") and (title in ("", "*", "evento") or title in fold(got.get("titulo")))
    if t in ("nota", "tarea"):
        return bool(fold(got.get("texto")))
    if t == "llamar":
        return fold(expected.get("nombre")).split()[-1] in fold(got.get("nombre"))
    if t == "temporizador":
        return got.get("minutos") == expected.get("minutos")
    return True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--model", required=True)
    ap.add_argument("--name", required=True)
    args = ap.parse_args()
    tok = AutoTokenizer.from_pretrained(args.model, trust_remote_code=True)
    model = AutoModelForCausalLM.from_pretrained(args.model, dtype=torch.float32, trust_remote_code=True, device_map={"": 0})  # fp32: en fp16 LFM3 (ruta PyTorch) se desborda y escribe basura
    model.eval()
    results = {}
    for split in ("holdout", "val"):
        path = os.path.join(args.data, f"{split}.jsonl")
        if not os.path.exists(path):
            continue
        rows = [json.loads(l) for l in open(path, encoding="utf-8") if l.strip()]
        ok = 0
        misses = []
        for r in rows:
            msgs = r["messages"][:2]
            expected = block(r["messages"][2]["content"]) if len(r["messages"]) > 2 else r.get("expected")
            enc = tok.apply_chat_template(msgs, add_generation_prompt=True, return_tensors="pt", return_dict=True)
            ids = (enc["input_ids"] if hasattr(enc, "keys") else enc).to(model.device)
            with torch.no_grad():
                out = model.generate(ids, max_new_tokens=96, do_sample=False)
            text = tok.decode(out[0][ids.shape[1]:], skip_special_tokens=True)
            if same(expected, block(text)):
                ok += 1
            else:
                misses.append({"pregunta": msgs[1]["content"].split("Pregunta: ")[-1], "esperado": expected, "respuesta": text[:200]})
        results[split] = {"bien": ok, "total": len(rows), "errores": len(rows) - ok, "fallos": misses[:15]}
        print(f"{args.name} · {split}: {ok}/{len(rows)} bien · {len(rows) - ok} errores")
    with open(f"/kaggle/working/eval-{args.name}.json", "w", encoding="utf-8") as f:
        json.dump(results, f, ensure_ascii=False, indent=2)


if __name__ == "__main__":
    main()
