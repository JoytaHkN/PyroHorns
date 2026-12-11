"""Opus-MT en→es (Xenova/opus-mt-en-es, Apache-2.0, ONNX int8) con onnxruntime: búsqueda en haz de 4.
Solo para preparar datos (fuera de la app). Variables: MT_DIR (modelo), MT_LIB (tokenizers de pip). Uso: translate(texto).
El tokenizer.json de Xenova trae un normalizador vacío que la biblioteca rechaza: cambiarlo por {"type": "NFKC"}."""
import os, sys, numpy as np
sys.path.insert(0, os.environ.get('MT_LIB', '/workspace/mt/pylib'))
import onnxruntime as ort
from tokenizers import Tokenizer
D = os.environ.get('MT_DIR', '/workspace/mt/models/Xenova/opus-mt-en-es/')
opts = ort.SessionOptions(); opts.log_severity_level = 3; opts.intra_op_num_threads = int(os.environ.get('MT_THREADS', '2'))
enc = ort.InferenceSession(D + 'onnx/encoder_model_quantized.onnx', opts)
dec = ort.InferenceSession(D + 'onnx/decoder_model_quantized.onnx', opts)
tok = Tokenizer.from_file(D + 'tokenizer.json')
START = PAD = 65000; EOS = 0

def _logsoftmax(x):
    x = x - x.max(-1, keepdims=True)
    return x - np.log(np.exp(x).sum(-1, keepdims=True))

def translate(text, beams=int(os.environ.get('MT_BEAMS', '4')), maxlen=256):
    ids = tok.encode(text).ids[:512]
    if ids and ids[-1] != EOS: ids = ids + [EOS]
    inp = np.array([ids], dtype=np.int64); mask = np.ones_like(inp)
    h = enc.run(None, {'input_ids': inp, 'attention_mask': mask})[0]
    hyps = [([START], 0.0)]; done = []
    limit = min(maxlen, int(len(ids) * 1.6) + 10)
    for _ in range(limit):
        n = len(hyps)
        seq = np.array([s for s, _ in hyps], dtype=np.int64)
        lg = dec.run(['logits'], {'encoder_attention_mask': np.repeat(mask, n, 0), 'input_ids': seq, 'encoder_hidden_states': np.repeat(h, n, 0)})[0][:, -1, :]
        lg[:, PAD] = -1e9
        lp = _logsoftmax(lg)
        cand = []
        for i, (s, sc) in enumerate(hyps):
            for t in np.argpartition(-lp[i], beams)[:beams]:
                cand.append((s + [int(t)], sc + float(lp[i, t])))
        cand.sort(key=lambda c: -c[1])
        hyps = []
        for s, sc in cand:
            if s[-1] == EOS: done.append((s, sc / (len(s) ** 1.0)))
            else: hyps.append((s, sc))
            if len(hyps) == beams: break
        if len(done) >= beams or not hyps: break
    if not done: done = [(s, sc / len(s)) for s, sc in hyps]
    best = max(done, key=lambda c: c[1])[0][1:]
    return tok.decode([t for t in best if t not in (EOS, PAD)])

if __name__ == '__main__':
    import time
    for s in ["Survival planning is nothing more than realizing something could happen that would put you in a survival situation.", "Remove the black cable from the working car's negative terminal.", "Build a fire in the rain so you know that when it is critical to get warm, you can do it."]:
        t = time.time(); print(translate(s), round(time.time() - t, 1), 's')
