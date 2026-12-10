package expo.modules.pyrohornsllama

class PyroHornsLlamaNative {
  init {
    System.loadLibrary("pyrohorns_llama")
  }

  external fun initBackend(crumbPath: String, libDir: String)

  external fun loadModel(path: String, contextTokens: Int, threads: Int, useMmap: Boolean): Long

  external fun generate(
    handle: Long,
    roles: Array<String>,
    contents: Array<String>,
    threads: Int,
    noThink: Boolean,
    sink: LlamaEventSink
  )

  external fun warm(handle: Long, roles: Array<String>, contents: Array<String>, threads: Int)

  external fun complete(
    handle: Long,
    roles: Array<String>,
    contents: Array<String>,
    threads: Int,
    noThink: Boolean,
    maxTokens: Int,
    singleLine: Boolean
  ): String

  external fun bench(handle: Long, nPrompt: Int, nGen: Int, threads: Int): String

  /** Visión (P77): una pregunta sobre una imagen con el complemento mmproj. Lanza RuntimeException con un mensaje corto. */
  external fun describeImage(handle: Long, mmproj: String, image: String, prompt: String, threads: Int, maxTokens: Int): String

  external fun unloadVision(handle: Long)

  external fun cancel(handle: Long)

  external fun unloadModel(handle: Long)

  external fun embed(path: String, texts: Array<String>, threads: Int): FloatArray?

  external fun embedFree()
}
