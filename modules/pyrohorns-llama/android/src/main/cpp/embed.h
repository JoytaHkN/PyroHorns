// v1 etapa 3: vectores de significado (embeddings) para buscar en los documentos. Solo usa llama.h, así se prueba fuera de Android.
#pragma once

#include <cmath>
#include <string>
#include <vector>

#include "llama.h"

namespace pyrohorns {

struct Embedder {
  llama_model * model = nullptr;
  llama_context * ctx = nullptr;
  llama_batch_ext * batch = nullptr;
  std::string path;

  void close() {
    if (batch != nullptr) llama_batch_ext_free(batch);
    if (ctx != nullptr) llama_free(ctx);
    if (model != nullptr) llama_model_free(model);
    batch = nullptr;
    ctx = nullptr;
    model = nullptr;
    path.clear();
  }

  bool open(const std::string & file, int threads) {
    if (ctx != nullptr && file == path) return true;
    close();
    llama_model_params mp = llama_model_default_params();
    mp.n_gpu_layers = 0;
    model = llama_model_load_from_file(file.c_str(), mp);
    if (model == nullptr) return false;
    llama_context_params cp = llama_context_default_params();
    cp.n_ctx = 512;
    cp.n_batch = 512;
    cp.n_ubatch = 512;
    cp.embeddings = true;
    cp.n_threads = threads;
    cp.n_threads_batch = threads;
    ctx = llama_init_from_model(model, cp);
    if (ctx != nullptr) batch = llama_batch_ext_init(ctx);
    if (batch == nullptr) {
      close();
      return false;
    }
    path = file;
    return true;
  }

  // El vector de un texto, ya normalizado (así el parecido es solo el producto). Vacío si falla.
  std::vector<float> embed(const std::string & text) {
    const llama_vocab * vocab = llama_model_get_vocab(model);
    std::vector<llama_token> tokens(512);
    int32_t n = llama_tokenize(vocab, text.c_str(), static_cast<int32_t>(text.size()), tokens.data(), 512, true, true);
    if (n < 0) {
      // No cabe: se toma el principio (conservando el último token, el de cierre).
      std::vector<llama_token> all(static_cast<size_t>(-n));
      n = llama_tokenize(vocab, text.c_str(), static_cast<int32_t>(text.size()), all.data(), -n, true, true);
      if (n <= 0) return {};
      tokens.assign(all.begin(), all.begin() + 511);
      tokens.push_back(all.back());
      n = 512;
    }
    if (n == 0) return {};
    llama_memory_t memory = llama_get_memory(ctx);
    if (memory != nullptr) llama_memory_clear(memory, true);
    llama_batch_ext_clear(batch);
    for (int32_t i = 0; i < n; ++i) {
      const int32_t idx = llama_batch_ext_add_token(batch, 0, tokens[static_cast<size_t>(i)]);
      llama_pos pos = i;
      llama_batch_ext_set_pos(batch, idx, &pos);
      llama_batch_ext_set_output_embd(batch, idx, true);
    }
    const llama_process_type type = llama_model_has_encoder(model) && !llama_model_has_decoder(model) ? LLAMA_PROCESS_TYPE_ENCODE : LLAMA_PROCESS_TYPE_DECODE;
    if (llama_process(ctx, type, batch) != 0) return {};
    const float * out = llama_get_embeddings_seq(ctx, 0);
    if (out == nullptr) return {};
    std::vector<float> v(out, out + llama_model_n_embd_out(model));
    float norm = 0.0f;
    for (float x : v) norm += x * x;
    norm = std::sqrt(norm);
    if (norm > 0.0f) {
      for (float & x : v) x /= norm;
    }
    return v;
  }
};

}  // namespace pyrohorns
