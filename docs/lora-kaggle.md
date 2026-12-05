# P95-b — Entrenar el LoRA de LFM3 en Kaggle

Datos (fuera del repo): `APK IA/datasets/lora/` → `train.jsonl` (972), `val.jsonl` (108), `holdout.jsonl` (11 órdenes de validación
nunca vistas). Se regeneran con `npx tsx scripts/lora/build-dataset.ts <MASSIVE es-ES.jsonl> <salida>` (en la caché).

## Dos formas de lanzarlo
**A. El agente lo lanza (recomendado):** en kaggle.com → tu perfil → Settings → API → «Create New Token» descarga `kaggle.json`.
Déjalo en `APK IA/secretos/kaggle.json` (fuera del repo; nunca se sube). Con eso el agente sube los datos, crea el cuaderno con GPU,
lo ejecuta y descarga el GGUF. La cuenta necesita el teléfono verificado para usar GPU (Settings → Phone verification).

**B. A mano en el navegador:**
1. Kaggle → Datasets → New Dataset → sube los tres `.jsonl` con el nombre `pyrohorns-lora`.
2. Kaggle → Code → New Notebook → Settings: Accelerator **GPU T4 x2**, Internet **On**. Add Data → `pyrohorns-lora`.
3. Sube `scripts/lora/train.py` y `scripts/lora/eval.py` (File → Upload) y ejecuta en celdas:
   ```
   !pip install -q -U transformers peft accelerate datasets
   !python eval.py  --data /kaggle/input/pyrohorns-lora --model LiquidAI/LFM3-1.7B --name base
   !python train.py --data /kaggle/input/pyrohorns-lora --out /kaggle/working
   !python eval.py  --data /kaggle/input/pyrohorns-lora --model /kaggle/working/merged --name lora
   ```
4. Descarga `/kaggle/working/LFM3-1.7B-PyroHorns-Q4_K_M.gguf`, `eval-base.json` y `eval-lora.json` y déjalos en `APK IA/`.

## Medida y criterio (fijado antes de medir)
Éxito si los errores del modelo adaptado bajan **más de un 70 %** respecto al base, en `holdout` y en `val`. Si no, se explica por qué
y se propone la siguiente opción (c: intérprete en la nube opcional). Tiempo estimado: ~30–60 min de GPU.
