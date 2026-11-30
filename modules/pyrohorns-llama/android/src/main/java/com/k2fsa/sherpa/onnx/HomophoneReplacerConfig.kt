// Copiado sin cambios de sherpa-onnx v1.13.8 (sherpa-onnx/kotlin-api/HomophoneReplacerConfig.kt), Apache-2.0. Ver THIRD_PARTY_NOTICES.md.
package com.k2fsa.sherpa.onnx

data class HomophoneReplacerConfig(
    var dictDir: String = "", // unused
    var lexicon: String = "",
    var ruleFsts: String = "",
)
