// Copiado sin cambios de sherpa-onnx v1.13.8 (sherpa-onnx/kotlin-api/QnnConfig.kt), Apache-2.0. Ver THIRD_PARTY_NOTICES.md.
package com.k2fsa.sherpa.onnx

data class QnnConfig(
    var backendLib: String = "",
    var contextBinary: String = "",
    var systemLib: String = "",
)
