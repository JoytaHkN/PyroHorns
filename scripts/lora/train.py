"""
P95-b — Entrenar un adaptador LoRA para LFM3 1.7B que pase frases a acciones de PyroHorns, y convertirlo a GGUF Q4_K_M.
Pensado para un cuaderno de Kaggle con GPU T4 (ver docs/lora-kaggle.md). Datos: train.jsonl y val.jsonl de
scripts/lora/build-dataset.ts, subidos como «dataset» de Kaggle. Licencias: LFM Open License v1.0 (permite modificarlo; solo limita
el uso comercial por encima de 10 M USD de facturación), MASSIVE CC-BY-4.0.

Uso en Kaggle:  !python train.py --data /kaggle/input/pyrohorns-lora --out /kaggle/working
"""
import argparse
import json
import os
import subprocess

import torch
from datasets import Dataset
from peft import LoraConfig, get_peft_model
from transformers import AutoModelForCausalLM, AutoTokenizer, Trainer, TrainingArguments

BASE = "LiquidAI/LFM3-1.7B"
# El mismo llama.cpp que lleva la app (scripts/vendor-llama.sh): el GGUF tiene que cargar en el teléfono.
LLAMA_REPO = "https://github.com/andriydruk/llama.cpp-android"
LLAMA_COMMIT = "dc33e6131e3f93ed388bc1132780d5728f3ad857"


def load(path):
    with open(path, encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]


def encode(tok, example, max_len):
    """Solo se aprende la respuesta (el bloque de acción); la instrucción y la pregunta no cuentan en la pérdida."""
    msgs = example["messages"]
    prompt = tok.apply_chat_template(msgs[:2], tokenize=False, add_generation_prompt=True)
    answer = msgs[2]["content"] + (tok.eos_token or "")
    p = tok(prompt, add_special_tokens=False)["input_ids"]
    a = tok(answer, add_special_tokens=False)["input_ids"]
    ids = (p + a)[:max_len]
    labels = ([-100] * len(p) + a)[:max_len]
    return {"input_ids": ids, "labels": labels, "attention_mask": [1] * len(ids)}


def collate(batch, pad_id):
    n = max(len(b["input_ids"]) for b in batch)
    out = {k: [] for k in ("input_ids", "labels", "attention_mask")}
    for b in batch:
        extra = n - len(b["input_ids"])
        out["input_ids"].append(b["input_ids"] + [pad_id] * extra)
        out["labels"].append(b["labels"] + [-100] * extra)
        out["attention_mask"].append(b["attention_mask"] + [0] * extra)
    return {k: torch.tensor(v) for k, v in out.items()}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--out", default="/kaggle/working")
    ap.add_argument("--epochs", type=float, default=2.0)
    ap.add_argument("--rank", type=int, default=16)
    ap.add_argument("--max-len", type=int, default=1024)
    args = ap.parse_args()

    tok = AutoTokenizer.from_pretrained(BASE, trust_remote_code=True)
    if tok.pad_token is None:
        tok.pad_token = tok.eos_token
    # La T4 no tiene bf16: el modelo base y el entrenamiento en fp32 (≈ 7 GB), estable.
    model = AutoModelForCausalLM.from_pretrained(BASE, dtype=torch.float32, trust_remote_code=True, device_map={"": 0})  # una sola GPU
    model.gradient_checkpointing_enable(gradient_checkpointing_kwargs={"use_reentrant": False})
    model.enable_input_require_grads()
    lora = LoraConfig(r=args.rank, lora_alpha=2 * args.rank, lora_dropout=0.05, task_type="CAUSAL_LM", target_modules="all-linear")
    model = get_peft_model(model, lora)
    model.print_trainable_parameters()

    train = Dataset.from_list([encode(tok, e, args.max_len) for e in load(os.path.join(args.data, "train.jsonl"))])
    val = Dataset.from_list([encode(tok, e, args.max_len) for e in load(os.path.join(args.data, "val.jsonl"))])
    trainer = Trainer(
        model=model,
        args=TrainingArguments(
            output_dir=os.path.join(args.out, "lora"),
            num_train_epochs=args.epochs,
            per_device_train_batch_size=2,
            gradient_accumulation_steps=8,
            learning_rate=2e-4,
            lr_scheduler_type="cosine",
            warmup_steps=6,  # ≈ 5 % de los ~120 pasos (las versiones nuevas ya no aceptan warmup_ratio)
            logging_steps=10,
            eval_strategy="epoch",
            save_strategy="no",
            fp16=False,  # fp32 puro: la media precisión desborda LFM3 con la ruta PyTorch (ruido y «unspecified launch failure»)
            report_to=[],
        ),
        train_dataset=train,
        eval_dataset=val,
        data_collator=lambda b: collate(b, tok.pad_token_id),
    )
    trainer.train()
    print("Validación interna:", trainer.evaluate())

    merged_dir = os.path.join(args.out, "merged")
    model.merge_and_unload().save_pretrained(merged_dir, safe_serialization=True)
    tok.save_pretrained(merged_dir)
    to_gguf(merged_dir, args.out)


def to_gguf(merged_dir, out):
    """HF → GGUF f16 → Q4_K_M con el llama.cpp de la app."""
    src = os.path.join(out, "llama.cpp")
    if not os.path.isdir(src):
        subprocess.run(["git", "clone", "--filter=blob:none", LLAMA_REPO, src], check=True)
        subprocess.run(["git", "-C", src, "checkout", LLAMA_COMMIT], check=True)
        subprocess.run(["pip", "install", "-q", "-r", os.path.join(src, "requirements", "requirements-convert_hf_to_gguf.txt")], check=False)
        subprocess.run(["cmake", "-S", src, "-B", os.path.join(src, "build"), "-DLLAMA_CURL=OFF", "-DGGML_CUDA=OFF"], check=True)
        subprocess.run(["cmake", "--build", os.path.join(src, "build"), "--target", "llama-quantize", "-j", "4"], check=True)
    f16 = os.path.join(out, "LFM3-1.7B-PyroHorns-f16.gguf")
    q4 = os.path.join(out, "LFM3-1.7B-PyroHorns-Q4_K_M.gguf")
    subprocess.run(["python", os.path.join(src, "convert_hf_to_gguf.py"), merged_dir, "--outtype", "f16", "--outfile", f16], check=True)
    quant = os.path.join(src, "build", "bin", "llama-quantize")
    subprocess.run([quant, f16, q4, "Q4_K_M"], check=True)
    os.remove(f16)
    print("Listo:", q4)


if __name__ == "__main__":
    main()
