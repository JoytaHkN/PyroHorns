// Voz y dictado en el escritorio (P087, fase 4): las mismas voces y modelos del teléfono (paquetes .tar.bz2 de sherpa-onnx),
// leídos con el motor `sherpa-onnx` como proceso aparte (como llama-server) y reproducidos con rodio.
// Reproduce `PyroHornsVoices.kt` y `PyroHornsAsr.kt` (carpetas, descompresión, marca del paquete, limpieza).
// Sin `cargo` en el teléfono: se prueba en GitHub Actions; con sonido real, «sin probar en un PC».

use crate::archivos::ruta;
use serde_json::{json, Value};
use std::fs;
use std::io::{BufReader, Read};
use std::path::{Component, Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Condvar, Mutex, OnceLock};
use std::time::{Duration, Instant};

static DATOS: OnceLock<PathBuf> = OnceLock::new();
static RECURSOS: OnceLock<PathBuf> = OnceLock::new();

pub fn configurar(datos: PathBuf, recursos: PathBuf) {
    let _ = DATOS.set(datos);
    let _ = RECURSOS.set(recursos);
}

pub fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}

pub fn texto<'a>(a: &'a Value, clave: &str) -> Result<&'a str, String> {
    a.get(clave).and_then(|v| v.as_str()).ok_or_else(|| format!("Falta «{clave}»."))
}

pub fn numero(a: &Value, clave: &str, otro: f64) -> f64 {
    a.get(clave).and_then(|v| v.as_f64()).unwrap_or(otro)
}

fn base() -> PathBuf {
    DATOS.get().cloned().unwrap_or_else(|| std::env::temp_dir().join("pyrohorns"))
}

/// Carpeta de las voces (`voces`) o de los modelos de dictado (`dictado`); se crea al pedirla.
pub fn raiz(nombre: &str) -> PathBuf {
    let r = base().join(nombre);
    let _ = fs::create_dir_all(&r);
    r
}

fn con_barras(p: &Path) -> String {
    p.to_string_lossy().replace('\\', "/")
}

// ---------- Descompresión ----------

/// Una ruta de dentro de un paquete, siempre relativa y sin `..`.
fn dentro(base: &Path, relativa: &str) -> Result<PathBuf, String> {
    let r = Path::new(relativa);
    if r.components().any(|c| !matches!(c, Component::Normal(_))) {
        return Err("Paquete no válido.".into());
    }
    Ok(base.join(r))
}

/// El nombre de un archivo del paquete sin su carpeta principal («paquete/tokens.txt» → «tokens.txt»).
fn sin_carpeta(nombre: &str) -> String {
    let n = nombre.trim_start_matches("./");
    n.split_once('/').map(|x| x.1).unwrap_or(n).to_string()
}

fn abrir_paquete(origen: &Path) -> Result<tar::Archive<bzip2::read::BzDecoder<BufReader<fs::File>>>, String> {
    let f = fs::File::open(origen).map_err(|e| format!("No se pudo abrir el paquete: {e}"))?;
    Ok(tar::Archive::new(bzip2::read::BzDecoder::new(BufReader::new(f))))
}

fn reemplazar(tmp: &Path, destino: &Path) -> Result<(), String> {
    if destino.exists() {
        fs::remove_dir_all(destino).map_err(err)?;
    }
    fs::rename(tmp, destino).map_err(|e| format!("No se pudo guardar el paquete: {e}"))
}

/// Descomprime una voz: `model.onnx`, `tokens.txt` y `MODEL_CARD` en `dest` y, si faltan, los datos de pronunciación (espeak-ng) en `datos`.
fn extraer_voz(fuente: &Path, dest: &Path, datos: &Path, marca: &str) -> Result<(), String> {
    let voz_tmp = PathBuf::from(format!("{}.tmp", dest.display()));
    let datos_tmp = PathBuf::from(format!("{}.tmp", datos.display()));
    let _ = fs::remove_dir_all(&voz_tmp);
    let _ = fs::remove_dir_all(&datos_tmp);
    fs::create_dir_all(&voz_tmp).map_err(err)?;
    let guardar_datos = !datos.join("phontab").is_file();
    for e in abrir_paquete(fuente)?.entries().map_err(err)? {
        let mut e = e.map_err(err)?;
        if !e.header().entry_type().is_file() {
            continue;
        }
        let nombre = e.path().map_err(err)?.to_string_lossy().replace('\\', "/");
        let p = sin_carpeta(&nombre);
        let fuera = if let Some(resto) = p.strip_prefix("espeak-ng-data/") {
            if guardar_datos { dentro(&datos_tmp, resto)? } else { continue }
        } else if p.ends_with(".onnx") && !p.contains('/') {
            voz_tmp.join("model.onnx")
        } else if p == "tokens.txt" || p == "MODEL_CARD" {
            voz_tmp.join(&p)
        } else {
            continue;
        };
        if let Some(padre) = fuera.parent() {
            fs::create_dir_all(padre).map_err(err)?;
        }
        let mut out = fs::File::create(&fuera).map_err(err)?;
        std::io::copy(&mut e, &mut out).map_err(err)?;
    }
    if !voz_tmp.join("model.onnx").is_file() || !voz_tmp.join("tokens.txt").is_file() {
        return Err("El paquete de la voz no está completo.".into());
    }
    fs::File::create(voz_tmp.join(format!("fuente-{marca}"))).map_err(err)?;
    if guardar_datos {
        if !datos_tmp.join("phontab").is_file() {
            return Err("El paquete no trae los datos de pronunciación.".into());
        }
        reemplazar(&datos_tmp, datos)?;
    }
    reemplazar(&voz_tmp, dest)
}

/// Descomprime un modelo de dictado: solo los archivos de la carpeta principal (sin audios de ejemplo). Deja `tipo` y la marca.
fn extraer_dictado(archivo: &Path, dest: &Path, tipo: &str, marca: &str) -> Result<(), String> {
    let tmp = PathBuf::from(format!("{}.tmp", dest.display()));
    let _ = fs::remove_dir_all(&tmp);
    fs::create_dir_all(&tmp).map_err(err)?;
    for e in abrir_paquete(archivo)?.entries().map_err(err)? {
        let mut e = e.map_err(err)?;
        if !e.header().entry_type().is_file() {
            continue;
        }
        let nombre = e.path().map_err(err)?.to_string_lossy().replace('\\', "/");
        let p = sin_carpeta(&nombre);
        if p.is_empty() || p.contains('/') {
            continue;
        }
        let mut out = fs::File::create(dentro(&tmp, &p)?).map_err(err)?;
        std::io::copy(&mut e, &mut out).map_err(err)?;
    }
    fs::write(tmp.join("tipo"), tipo).map_err(err)?;
    fs::File::create(tmp.join(format!("fuente-{marca}"))).map_err(err)?;
    if !tmp.join("tokens.txt").is_file() {
        return Err("El paquete del modelo de dictado no está completo.".into());
    }
    reemplazar(&tmp, dest)
}

/// Borra lo que no está en `keep` («id:marca»): voces quitadas del catálogo, paquetes de otra versión y restos a medias.
/// Los datos de pronunciación se conservan, y las descargas en curso (`.tar.bz2.part`) para poder continuarlas.
fn limpiar(raiz: &Path, keep: &[String]) {
    let quiere: Vec<(&str, &str)> = keep.iter().map(|k| k.split_once(':').unwrap_or((k.as_str(), ""))).collect();
    let Ok(hijos) = fs::read_dir(raiz) else { return };
    for h in hijos.flatten() {
        let nombre = h.file_name().to_string_lossy().to_string();
        if nombre == "espeak-ng-data" {
            continue;
        }
        let vigente = h.path().is_dir() && quiere.iter().any(|(id, marca)| *id == nombre && h.path().join(format!("fuente-{marca}")).exists());
        let parcial = nombre.ends_with(".tar.bz2.part") && quiere.iter().any(|(id, _)| *id == nombre.split('.').next().unwrap_or(""));
        if !vigente && !parcial {
            let _ = if h.path().is_dir() { fs::remove_dir_all(h.path()) } else { fs::remove_file(h.path()) };
        }
    }
}

/// Solo se borra lo que está dentro de las carpetas de voces y de dictado.
fn borrar(p: &Path) -> Result<(), String> {
    let permitido = [raiz("voces"), raiz("dictado")];
    let canon = p.canonicalize().ok();
    let Some(c) = canon else { return Ok(()) };
    if !permitido.iter().filter_map(|r| r.canonicalize().ok()).any(|r| c.starts_with(&r) && c != r) {
        return Err("Solo se pueden borrar voces y modelos de dictado.".into());
    }
    let r = if c.is_dir() { fs::remove_dir_all(&c) } else { fs::remove_file(&c) };
    r.map_err(err)
}

// ---------- Generar la voz ----------

/// Duración en segundos de un WAV (PCM): tamaño de los datos entre bytes por segundo.
pub fn duracion_wav(b: &[u8]) -> f64 {
    let (mut i, mut por_segundo, mut datos) = (12usize, 0u32, 0u32);
    while i + 8 <= b.len() {
        let tam = u32::from_le_bytes([b[i + 4], b[i + 5], b[i + 6], b[i + 7]]);
        match &b[i..i + 4] {
            b"fmt " if i + 20 <= b.len() => por_segundo = u32::from_le_bytes([b[i + 16], b[i + 17], b[i + 18], b[i + 19]]),
            b"data" => {
                datos = tam.min((b.len() - i - 8) as u32);
                break;
            }
            _ => {}
        }
        i += 8 + tam as usize + (tam as usize & 1);
    }
    if por_segundo == 0 { 0.0 } else { datos as f64 / por_segundo as f64 }
}

/// Lo que recibe `sherpa-onnx-offline-tts` (el texto, sin guion inicial para que no se tome por una opción).
pub fn argumentos_tts(dir: &Path, datos: &Path, sid: i64, velocidad: f64, salida: &Path, texto: &str) -> Vec<String> {
    vec![
        format!("--vits-model={}", dir.join("model.onnx").display()),
        format!("--vits-tokens={}", dir.join("tokens.txt").display()),
        format!("--vits-data-dir={}", datos.display()),
        format!("--sid={sid}"),
        format!("--speed={}", if velocidad > 0.0 { velocidad } else { 1.0 }),
        "--num-threads=2".into(),
        format!("--output-filename={}", salida.display()),
        texto.trim_start_matches(|c: char| c == '-' || c.is_whitespace()).to_string(),
    ]
}

/// El motor de sherpa-onnx junto a la aplicación (`sherpa/bin` y `sherpa/lib`).
pub fn motor(programa: &str) -> Result<Command, String> {
    let dir = RECURSOS.get().ok_or("La voz no está lista.")?.join("sherpa");
    let exe = dir.join("bin").join(if cfg!(windows) { format!("{programa}.exe") } else { programa.to_string() });
    if !exe.is_file() {
        return Err("Falta el motor de voz (sherpa-onnx) junto a la aplicación.".into());
    }
    let mut cmd = Command::new(exe);
    let (bin, lib) = (dir.join("bin"), dir.join("lib"));
    if cfg!(windows) {
        let previo = std::env::var_os("PATH").unwrap_or_default();
        let mut rutas = vec![bin, lib];
        rutas.extend(std::env::split_paths(&previo));
        if let Ok(nuevo) = std::env::join_paths(rutas) {
            cmd.env("PATH", nuevo);
        }
    } else {
        cmd.env("LD_LIBRARY_PATH", &lib);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    Ok(cmd)
}

/// Ejecuta el proceso, lo corta si se pide parar (`parada`) o tarda demasiado, y devuelve el final de su registro si falla.
pub fn correr(mut cmd: Command, registro: &Path, salida: Option<&Path>, parada: impl Fn() -> bool, limite: Duration) -> Result<(), String> {
    let log = fs::File::create(registro).map_err(err)?;
    let stdout = match salida {
        Some(p) => Stdio::from(fs::File::create(p).map_err(err)?),
        None => Stdio::null(),
    };
    let mut hijo = cmd.stdin(Stdio::null()).stdout(stdout).stderr(log).spawn().map_err(|e| format!("No se pudo arrancar el motor de voz: {e}"))?;
    let inicio = Instant::now();
    let estado = loop {
        if let Some(s) = hijo.try_wait().map_err(err)? {
            break s;
        }
        if parada() || inicio.elapsed() > limite {
            let _ = hijo.kill();
            let _ = hijo.wait();
            let _ = fs::remove_file(registro);
            return if parada() { Ok(()) } else { Err("El motor de voz tardó demasiado.".into()) };
        }
        std::thread::sleep(Duration::from_millis(25));
    };
    let mut cola = String::new();
    let _ = fs::File::open(registro).and_then(|mut f| f.read_to_string(&mut cola));
    let _ = fs::remove_file(registro);
    if estado.success() {
        Ok(())
    } else {
        Err(format!("El motor de voz falló: {}", cola.lines().rev().find(|l| !l.trim().is_empty()).unwrap_or("sin detalle")))
    }
}

static SERIE: AtomicU64 = AtomicU64::new(0);

pub fn temporal(ext: &str) -> PathBuf {
    let d = std::env::temp_dir().join("pyrohorns-voz");
    let _ = fs::create_dir_all(&d);
    d.join(format!("{}-{}.{ext}", std::process::id(), SERIE.fetch_add(1, Ordering::Relaxed)))
}

/// Genera la frase y la deja como WAV en `salida`. `parada` la corta (devuelve Ok sin archivo).
fn generar(dir: &Path, datos: &Path, texto: &str, sid: i64, velocidad: f64, salida: &Path, parada: impl Fn() -> bool) -> Result<(), String> {
    if texto.trim().is_empty() {
        return Err("No hay texto que leer.".into());
    }
    if !dir.join("model.onnx").is_file() || !datos.join("phontab").is_file() {
        return Err("La voz no está instalada.".into());
    }
    let mut cmd = motor("sherpa-onnx-offline-tts")?;
    cmd.args(argumentos_tts(dir, datos, sid, velocidad, salida, texto));
    correr(cmd, &salida.with_extension("log"), None, parada, Duration::from_secs(180))?;
    Ok(())
}

// ---------- Cola de lectura ----------
// Varias frases llegan a la vez (una por trozo de texto): se generan y suenan en el orden en que llegaron, y mientras una suena
// la siguiente ya se está generando. «Parar» sube la época: lo que esperaba se salta y lo que sonaba se corta.

struct Turno {
    actual: Mutex<u64>,
    aviso: Condvar,
}

struct Paso<'a>(&'a Turno);

impl Turno {
    const fn nuevo() -> Self {
        Turno { actual: Mutex::new(0), aviso: Condvar::new() }
    }
    /// Espera a que sea el turno `n`; al soltar el resultado pasa al siguiente, pase lo que pase.
    fn entrar(&self, n: u64) -> Paso<'_> {
        let mut a = self.actual.lock().unwrap_or_else(|e| e.into_inner());
        while *a != n {
            a = self.aviso.wait(a).unwrap_or_else(|e| e.into_inner());
        }
        Paso(self)
    }
}

impl Drop for Paso<'_> {
    fn drop(&mut self) {
        *self.0.actual.lock().unwrap_or_else(|e| e.into_inner()) += 1;
        self.0.aviso.notify_all();
    }
}

static BOLETO: AtomicU64 = AtomicU64::new(0);
static EPOCA: AtomicU64 = AtomicU64::new(0);
static GENERAR: Turno = Turno::nuevo();
static SONAR: Turno = Turno::nuevo();

fn reproducir(wav: &Path, epoca: u64) -> Result<(), String> {
    let (_flujo, mango) = rodio::OutputStream::try_default().map_err(|e| format!("No hay salida de sonido: {e}"))?;
    let sink = rodio::Sink::try_new(&mango).map_err(err)?;
    let f = fs::File::open(wav).map_err(err)?;
    sink.append(rodio::Decoder::new(BufReader::new(f)).map_err(err)?);
    while !sink.empty() {
        if EPOCA.load(Ordering::SeqCst) != epoca {
            sink.stop();
            break;
        }
        std::thread::sleep(Duration::from_millis(30));
    }
    Ok(())
}

/// Lee una frase en voz alta y vuelve cuando termina (o se corta).
fn hablar(dir: &Path, datos: &Path, texto: &str, sid: i64, velocidad: f64) -> Result<(), String> {
    let epoca = EPOCA.load(Ordering::SeqCst);
    let parada = move || EPOCA.load(Ordering::SeqCst) != epoca;
    let boleto = BOLETO.fetch_add(1, Ordering::SeqCst);
    let wav = temporal("wav");
    let hecho = {
        let _paso = GENERAR.entrar(boleto);
        if parada() { Ok(false) } else { generar(dir, datos, texto, sid, velocidad, &wav, parada).map(|_| wav.is_file()) }
    };
    let _paso = SONAR.entrar(boleto);
    let r = match hecho {
        Ok(true) if !parada() => reproducir(&wav, epoca),
        Ok(_) => Ok(()),
        Err(e) => Err(e),
    };
    let _ = fs::remove_file(&wav);
    r
}

fn parar() {
    EPOCA.fetch_add(1, Ordering::SeqCst);
}

// ---------- Operaciones ----------

pub fn despachar(op: &str, a: &Value) -> Result<Value, String> {
    match op {
        "voices_dir" => Ok(json!(con_barras(&raiz("voces")))),
        "dictation_dir" => Ok(json!(con_barras(&raiz("dictado")))),
        "voice_extract" => {
            let fuente = texto(a, "source")?;
            if fuente.starts_with("asset:") {
                return Err("Esta voz no viene incluida en el escritorio: se descarga.".into());
            }
            extraer_voz(&ruta(fuente), &ruta(texto(a, "dest")?), &ruta(texto(a, "data")?), texto(a, "stamp")?).map(|_| Value::Null)
        }
        "dictation_extract" => extraer_dictado(&ruta(texto(a, "archive")?), &ruta(texto(a, "dest")?), texto(a, "kind")?, texto(a, "stamp")?).map(|_| Value::Null),
        "voice_prune" => {
            let keep: Vec<String> = a.get("keep").and_then(|v| v.as_array()).map(|l| l.iter().filter_map(|t| t.as_str().map(String::from)).collect()).unwrap_or_default();
            limpiar(&raiz("voces"), &keep);
            Ok(Value::Null)
        }
        "voice_delete" => {
            parar();
            borrar(&ruta(texto(a, "path")?)).map(|_| Value::Null)
        }
        "voice_stop" => {
            parar();
            Ok(Value::Null)
        }
        "voice_speak" => hablar(&ruta(texto(a, "dir")?), &ruta(texto(a, "data")?), texto(a, "text")?, numero(a, "sid", 0.0) as i64, numero(a, "speed", 1.0)).map(|_| Value::Null),
        "voice_measure" => {
            let (dir, datos) = (ruta(texto(a, "dir")?), ruta(texto(a, "data")?));
            let wav = temporal("wav");
            let inicio = Instant::now();
            let r = generar(&dir, &datos, texto(a, "text")?, numero(a, "sid", 0.0) as i64, 1.0, &wav, || false);
            let ms = inicio.elapsed().as_millis() as u64;
            let segundos = fs::read(&wav).map(|b| duracion_wav(&b)).unwrap_or(0.0);
            let _ = fs::remove_file(&wav);
            r.map(|_| json!(json!({ "ms": ms, "seconds": segundos }).to_string()))
        }
        "voice_to_file" => {
            let salida = ruta(texto(a, "out")?);
            if let Some(p) = salida.parent() {
                fs::create_dir_all(p).map_err(err)?;
            }
            generar(&ruta(texto(a, "dir")?), &ruta(texto(a, "data")?), texto(a, "text")?, numero(a, "sid", 0.0) as i64, numero(a, "speed", 1.0), &salida, || false)?;
            Ok(json!(fs::read(&salida).map(|b| duracion_wav(&b)).map_err(err)?))
        }
        "listen_once" | "listen_stop" | "listen_discard" => crate::dictado::despachar(op, a),
        otro => Err(format!("Operación de voz desconocida: {otro}")),
    }
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use std::io::Write;

    fn carpeta(nombre: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("pyro-voz-{}-{nombre}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    /// Un paquete como los de sherpa-onnx: una carpeta con el modelo, los tokens, los datos de pronunciación y audios de ejemplo.
    fn paquete(destino: &Path, con_datos: bool) {
        let f = fs::File::create(destino).unwrap();
        let mut t = tar::Builder::new(bzip2::write::BzEncoder::new(f, bzip2::Compression::fast()));
        let mut poner = |nombre: &str, datos: &[u8]| {
            let mut h = tar::Header::new_gnu();
            h.set_size(datos.len() as u64);
            h.set_mode(0o644);
            h.set_cksum();
            t.append_data(&mut h, nombre, datos).unwrap();
        };
        poner("vits-piper-es/es_ES-x.onnx", b"modelo");
        poner("vits-piper-es/tokens.txt", b"a 1");
        poner("vits-piper-es/MODEL_CARD", b"ficha");
        poner("vits-piper-es/test_wavs/0.wav", b"audio de ejemplo");
        if con_datos {
            poner("vits-piper-es/espeak-ng-data/phontab", b"tab");
            poner("vits-piper-es/espeak-ng-data/voices/es", b"v");
        }
        t.into_inner().unwrap().finish().unwrap().flush().unwrap();
    }

    #[test]
    fn una_voz_se_descomprime_con_su_marca_y_sus_datos() {
        let d = carpeta("voz");
        paquete(&d.join("p.tar.bz2"), true);
        extraer_voz(&d.join("p.tar.bz2"), &d.join("davefx"), &d.join("espeak-ng-data"), "abc").unwrap();
        assert_eq!(fs::read(d.join("davefx/model.onnx")).unwrap(), b"modelo");
        assert!(d.join("davefx/tokens.txt").is_file() && d.join("davefx/MODEL_CARD").is_file() && d.join("davefx/fuente-abc").is_file());
        assert!(!d.join("davefx/test_wavs").exists(), "los audios de ejemplo no se guardan");
        assert!(d.join("espeak-ng-data/phontab").is_file() && d.join("espeak-ng-data/voices/es").is_file());
        // Con los datos ya puestos, otra voz no los pisa.
        fs::write(d.join("espeak-ng-data/phontab"), "propio").unwrap();
        paquete(&d.join("q.tar.bz2"), true);
        extraer_voz(&d.join("q.tar.bz2"), &d.join("otra"), &d.join("espeak-ng-data"), "def").unwrap();
        assert_eq!(fs::read_to_string(d.join("espeak-ng-data/phontab")).unwrap(), "propio");
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn un_paquete_incompleto_no_queda_instalado() {
        let d = carpeta("incompleto");
        paquete(&d.join("p.tar.bz2"), false);
        assert!(extraer_voz(&d.join("p.tar.bz2"), &d.join("v"), &d.join("datos"), "x").unwrap_err().contains("pronunciación"));
        assert!(!d.join("v").exists());
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn el_dictado_guarda_solo_los_archivos_de_la_carpeta_principal() {
        let d = carpeta("dictado");
        paquete(&d.join("p.tar.bz2"), true);
        extraer_dictado(&d.join("p.tar.bz2"), &d.join("canary"), "canary", "123").unwrap();
        assert_eq!(fs::read_to_string(d.join("canary/tipo")).unwrap(), "canary");
        assert!(d.join("canary/tokens.txt").is_file() && d.join("canary/fuente-123").is_file());
        assert!(!d.join("canary/test_wavs").exists() && !d.join("canary/espeak-ng-data").exists());
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn las_rutas_de_un_paquete_no_pueden_salirse() {
        assert!(dentro(Path::new("/x"), "../fuera").is_err());
        assert!(dentro(Path::new("/x"), "/etc/passwd").is_err());
        assert!(dentro(Path::new("/x"), "a/b").is_ok());
        assert_eq!(sin_carpeta("./paquete/tokens.txt"), "tokens.txt");
        assert_eq!(sin_carpeta("tokens.txt"), "tokens.txt");
    }

    #[test]
    fn la_limpieza_deja_lo_vigente_los_datos_y_las_descargas_en_curso() {
        let d = carpeta("limpiar");
        for v in ["davefx", "vieja", "otra"] {
            fs::create_dir_all(d.join(v)).unwrap();
        }
        fs::File::create(d.join("davefx/fuente-aaa")).unwrap();
        fs::File::create(d.join("otra/fuente-vieja")).unwrap();
        fs::create_dir_all(d.join("espeak-ng-data")).unwrap();
        fs::File::create(d.join("daniela.tar.bz2.part")).unwrap();
        fs::File::create(d.join("huerfano.tar.bz2.part")).unwrap();
        limpiar(&d, &["davefx:aaa".into(), "otra:nueva".into(), "daniela:zzz".into()]);
        assert!(d.join("davefx").exists() && d.join("espeak-ng-data").exists() && d.join("daniela.tar.bz2.part").exists());
        assert!(!d.join("vieja").exists() && !d.join("otra").exists() && !d.join("huerfano.tar.bz2.part").exists());
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn la_duracion_de_un_wav_sale_de_su_cabecera() {
        // 16 kHz, 16 bits, mono: 32 000 bytes por segundo; 16 000 bytes de datos = 0,5 s.
        let mut w = b"RIFF\0\0\0\0WAVEfmt ".to_vec();
        w.extend_from_slice(&16u32.to_le_bytes());
        w.extend_from_slice(&[1, 0, 1, 0]);
        w.extend_from_slice(&16_000u32.to_le_bytes());
        w.extend_from_slice(&32_000u32.to_le_bytes());
        w.extend_from_slice(&[2, 0, 16, 0]);
        w.extend_from_slice(b"data");
        w.extend_from_slice(&16_000u32.to_le_bytes());
        w.extend(std::iter::repeat(0u8).take(16_000));
        assert!((duracion_wav(&w) - 0.5).abs() < 1e-9);
        assert_eq!(duracion_wav(b"no es un wav"), 0.0);
    }

    #[test]
    fn los_argumentos_del_motor_llevan_la_voz_los_datos_y_el_texto_sin_guion() {
        let a = argumentos_tts(Path::new("/v/davefx"), Path::new("/v/espeak-ng-data"), 2, 1.25, Path::new("/t/s.wav"), "--hola mundo");
        let modelo = format!("--vits-model={}", Path::new("/v/davefx").join("model.onnx").display());
        assert!(a.contains(&modelo) && a.contains(&format!("--vits-data-dir={}", Path::new("/v/espeak-ng-data").display())));
        assert!(a.contains(&"--sid=2".to_string()) && a.contains(&"--speed=1.25".to_string()));
        assert_eq!(a.last().unwrap(), "hola mundo");
        assert!(argumentos_tts(Path::new("a"), Path::new("b"), 0, 0.0, Path::new("c"), "x").contains(&"--speed=1".to_string()));
    }

    #[test]
    fn el_turno_respeta_el_orden_de_llegada() {
        static T: Turno = Turno::nuevo();
        let orden = std::sync::Arc::new(Mutex::new(Vec::new()));
        let hilos: Vec<_> = (0..5u64)
            .rev()
            .map(|n| {
                let o = orden.clone();
                std::thread::spawn(move || {
                    let _p = T.entrar(n);
                    o.lock().unwrap().push(n);
                })
            })
            .collect();
        for h in hilos {
            h.join().unwrap();
        }
        assert_eq!(*orden.lock().unwrap(), vec![0, 1, 2, 3, 4]);
    }

    #[test]
    fn un_proceso_que_falla_deja_su_ultima_linea_y_uno_parado_no_da_error() {
        let d = carpeta("proceso");
        #[cfg(not(windows))]
        {
            let mut c = Command::new("sh");
            c.args(["-c", "echo uno >&2; echo se rompió >&2; exit 3"]);
            let e = correr(c, &d.join("a.log"), None, || false, Duration::from_secs(5)).unwrap_err();
            assert!(e.contains("se rompió"), "{e}");
            let mut c = Command::new("sh");
            c.args(["-c", "sleep 30"]);
            assert!(correr(c, &d.join("b.log"), None, || true, Duration::from_secs(5)).is_ok());
            let mut c = Command::new("sh");
            c.args(["-c", "sleep 30"]);
            assert!(correr(c, &d.join("c.log"), None, || false, Duration::from_millis(200)).unwrap_err().contains("tardó"));
        }
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn sin_el_motor_no_arranca_y_lo_dice() {
        assert!(motor("sherpa-onnx-offline-tts-que-no-existe").is_err());
    }
}
