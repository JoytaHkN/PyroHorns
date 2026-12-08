# El JNI (llama-jni.cpp) llama por nombre a LlamaEventSink.emit: R8 no puede renombrarlo ni quitarlo.
-keep interface expo.modules.pyrohornsllama.LlamaEventSink { *; }
-keep class * implements expo.modules.pyrohornsllama.LlamaEventSink { *; }
-keep class expo.modules.pyrohornsllama.PyroHornsLlamaNative { *; }
# P47: el JNI de sherpa-onnx lee las clases de configuración y sus campos por nombre.
-keep class com.k2fsa.sherpa.onnx.** { *; }
# commons-compress nombra compresores opcionales que no se incluyen ni se usan.
-dontwarn org.tukaani.xz.**
-dontwarn com.github.luben.zstd.**
-dontwarn org.brotli.dec.**
-dontwarn org.objectweb.asm.**
# PdfBox nombra un decodificador JPEG 2000 opcional que no se incluye.
-dontwarn com.gemalto.jp2.**
# La terminal de Termux llama a su código nativo por nombre.
-keep class com.termux.** { *; }
