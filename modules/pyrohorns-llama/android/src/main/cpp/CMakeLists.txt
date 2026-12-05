cmake_minimum_required(VERSION 3.22.1)
project(pyrohorns_llama C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_C_STANDARD 11)

get_filename_component(PYROHORNS_LLAMA_ROOT "${CMAKE_CURRENT_LIST_DIR}/../../../.." ABSOLUTE)
set(LLAMA_DIR "${PYROHORNS_LLAMA_ROOT}/cpp/llama.cpp")

if(NOT EXISTS "${LLAMA_DIR}/CMakeLists.txt")
  message(FATAL_ERROR "Falta llama.cpp en ${LLAMA_DIR}. Ejecuta sh scripts/vendor-llama.sh")
endif()

# P77 (visión): libmtmd (MIT) de llama.cpp, sin vídeo (necesita ffmpeg y subprocesos) ni las herramientas de línea de órdenes.
set(LLAMA_BUILD_MTMD ON CACHE BOOL "" FORCE)
set(MTMD_VIDEO OFF CACHE BOOL "" FORCE)
# M6-1/M6-2: common de llama.cpp (plantillas Jinja con common/chat y gramáticas), sin HTTPS ni subprocesos: no descarga nada.
set(LLAMA_BUILD_COMMON ON CACHE BOOL "" FORCE)
set(LLAMA_OPENSSL OFF CACHE BOOL "" FORCE)
set(LLAMA_SUBPROCESS OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_TESTS OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_TOOLS OFF CACHE BOOL "" FORCE)

add_subdirectory("${LLAMA_DIR}" "${CMAKE_CURRENT_BINARY_DIR}/llama.cpp")

add_library(pyrohorns_llama SHARED llama-jni.cpp)

target_include_directories(pyrohorns_llama PRIVATE
  "${LLAMA_DIR}/include"
  "${LLAMA_DIR}/ggml/include"
  "${LLAMA_DIR}/tools/mtmd"
  "${LLAMA_DIR}/common"
)

target_link_libraries(pyrohorns_llama llama-common llama ggml mtmd android log)

# --- Voz (P25): whisper.cpp (MIT) ---------------------------------------------------------------------------------------
# Se compila en un proyecto CMake aparte (ExternalProject) con su propio ggml, en bibliotecas estáticas y con los símbolos
# ocultos. Así no choca con el ggml de llama.cpp, que va en bibliotecas compartidas propias. La biblioteca resultante
# (libpyrohorns_whisper.so y, desde P48, libpyrohorns_whisper_fast.so) exporta solo las funciones JNI.
set(WHISPER_DIR "${PYROHORNS_LLAMA_ROOT}/cpp/whisper.cpp")
if(NOT EXISTS "${WHISPER_DIR}/CMakeLists.txt")
  message(FATAL_ERROR "Falta whisper.cpp en ${WHISPER_DIR}. Ejecuta sh scripts/vendor-whisper.sh")
endif()
include(ExternalProject)

# P48: dos versiones. La genérica (armv8-a) funciona en cualquier móvil arm64; la rápida usa dotprod y fp16, que tienen
# casi todos los móviles desde 2018 (con llama.cpp dieron ≈ 2,5× en este teléfono). La app carga la rápida solo si la CPU
# anuncia esas instrucciones (PyroHornsWhisperNative); si no, la genérica. Ambas exportan las mismas funciones JNI.
# Las dos comparten SOURCE_DIR y el CMake de whisper.cpp escribe en él al configurar (bindings/javascript/package.json):
# configuradas a la vez chocaban y la compilación fallaba al azar ("configure_file: No such file or directory", 2026-12-04).
# La segunda espera a la primera (DEPENDS_ON).
function(pyrohorns_whisper NAME ARCH DEPENDS_ON)
  set(WAIT_FOR "")
  if(DEPENDS_ON)
    set(WAIT_FOR DEPENDS ${DEPENDS_ON})
  endif()
  set(BIN "${CMAKE_CURRENT_BINARY_DIR}/whisper-build-${NAME}")
  set(LIBS
    "${BIN}/lib/libwhisper.a"
    "${BIN}/lib/libggml.a"
    "${BIN}/lib/libggml-cpu.a"
    "${BIN}/lib/libggml-base.a")
  ExternalProject_Add(whisper_ext_${NAME}
    SOURCE_DIR "${WHISPER_DIR}"
    BINARY_DIR "${BIN}"
    INSTALL_COMMAND ""
    CMAKE_ARGS
      -DCMAKE_TOOLCHAIN_FILE=${CMAKE_TOOLCHAIN_FILE}
      -DANDROID_ABI=${ANDROID_ABI}
      -DANDROID_PLATFORM=${ANDROID_PLATFORM}
      -DANDROID_STL=c++_shared
      -DCMAKE_BUILD_TYPE=Release
      -DBUILD_SHARED_LIBS=OFF
      -DCMAKE_POSITION_INDEPENDENT_CODE=ON
      -DCMAKE_C_VISIBILITY_PRESET=hidden
      -DCMAKE_CXX_VISIBILITY_PRESET=hidden
      -DCMAKE_VISIBILITY_INLINES_HIDDEN=ON
      -DCMAKE_ARCHIVE_OUTPUT_DIRECTORY=${BIN}/lib
      -DWHISPER_BUILD_EXAMPLES=OFF
      -DWHISPER_BUILD_TESTS=OFF
      -DWHISPER_BUILD_SERVER=OFF
      -DGGML_NATIVE=OFF
      -DGGML_OPENMP=OFF
      -DGGML_BACKEND_DL=OFF
      -DGGML_CPU_ALL_VARIANTS=OFF
      -DGGML_CPU_ARM_ARCH=${ARCH}
    BUILD_BYPRODUCTS ${LIBS}
    ${WAIT_FOR}
  )
  add_library(${NAME} SHARED whisper-jni.cpp)
  add_dependencies(${NAME} whisper_ext_${NAME})
  target_include_directories(${NAME} PRIVATE
    "${WHISPER_DIR}/include"
    "${WHISPER_DIR}/ggml/include"
  )
  target_link_libraries(${NAME} PRIVATE
    -Wl,--start-group ${LIBS} -Wl,--end-group
    android log
  )
endfunction()

pyrohorns_whisper(pyrohorns_whisper armv8-a "")
pyrohorns_whisper(pyrohorns_whisper_fast armv8.2-a+dotprod+fp16 whisper_ext_pyrohorns_whisper)

# --- Imágenes (P85): stable-diffusion.cpp (MIT) con su propio ggml, como whisper --------------------------------------------
# Biblioteca aparte (libpyrohorns_sd.so) con los símbolos ocultos: no choca con el ggml de llama.cpp ni con el de whisper.
# Solo la variante con dotprod y fp16 (generar imágenes en un móvil sin ellas no es viable). Versión fija: scripts/vendor-sd.sh.
set(SD_DIR "${PYROHORNS_LLAMA_ROOT}/cpp/stable-diffusion.cpp")
if(NOT EXISTS "${SD_DIR}/CMakeLists.txt")
  message(FATAL_ERROR "Falta stable-diffusion.cpp en ${SD_DIR}. Ejecuta sh scripts/vendor-sd.sh")
endif()
set(SD_BIN "${CMAKE_CURRENT_BINARY_DIR}/sd-build")
set(SD_LIBS
  "${SD_BIN}/lib/libstable-diffusion.a"
  "${SD_BIN}/lib/libggml.a"
  "${SD_BIN}/lib/libggml-cpu.a"
  "${SD_BIN}/lib/libggml-base.a")
ExternalProject_Add(sd_ext
  SOURCE_DIR "${SD_DIR}"
  BINARY_DIR "${SD_BIN}"
  INSTALL_COMMAND ""
  CMAKE_ARGS
    -DCMAKE_TOOLCHAIN_FILE=${CMAKE_TOOLCHAIN_FILE}
    -DANDROID_ABI=${ANDROID_ABI}
    -DANDROID_PLATFORM=${ANDROID_PLATFORM}
    -DANDROID_STL=c++_shared
    -DCMAKE_BUILD_TYPE=Release
    -DBUILD_SHARED_LIBS=OFF
    -DCMAKE_POSITION_INDEPENDENT_CODE=ON
    -DCMAKE_C_VISIBILITY_PRESET=hidden
    -DCMAKE_CXX_VISIBILITY_PRESET=hidden
    -DCMAKE_VISIBILITY_INLINES_HIDDEN=ON
    -DCMAKE_ARCHIVE_OUTPUT_DIRECTORY=${SD_BIN}/lib
    # El código de vídeo de sd.cpp (ffmpeg_process.cpp, no se usa) llama a posix_spawn, que Android declara desde la API 28:
    # referencias débiles del NDK para compilar con la API mínima de la app (en un Android viejo esa parte no existiría).
    "-DCMAKE_C_FLAGS=-D__ANDROID_UNAVAILABLE_SYMBOLS_ARE_WEAK__ -Wno-unguarded-availability"
    "-DCMAKE_CXX_FLAGS=-D__ANDROID_UNAVAILABLE_SYMBOLS_ARE_WEAK__ -Wno-unguarded-availability"
    -DSD_BUILD_EXAMPLES=OFF
    -DSD_BUILD_SHARED_LIBS=OFF
    -DSD_OPENSSL=OFF
    -DSD_WEBP=OFF
    -DSD_WEBM=OFF
    -DGGML_NATIVE=OFF
    -DGGML_OPENMP=OFF
    -DGGML_BACKEND_DL=OFF
    -DGGML_CPU_ALL_VARIANTS=OFF
    -DGGML_CPU_ARM_ARCH=armv8.2-a+dotprod+fp16
  BUILD_BYPRODUCTS ${SD_LIBS}
  # Después de whisper: no llenar de compilaciones paralelas la máquina de la CI.
  DEPENDS whisper_ext_pyrohorns_whisper_fast
)
add_library(pyrohorns_sd SHARED sd-jni.cpp)
add_dependencies(pyrohorns_sd sd_ext)
target_include_directories(pyrohorns_sd PRIVATE "${SD_DIR}/include")
target_link_libraries(pyrohorns_sd PRIVATE -Wl,--start-group ${SD_LIBS} -Wl,--end-group android log)
