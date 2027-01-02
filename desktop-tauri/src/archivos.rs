//! Archivos del escritorio: lo que en el teléfono hace `expo-file-system` (Kotlin). La interfaz lo llama de dos formas:
//! de forma síncrona por un protocolo propio (`pyrofs`, XHR síncrono, porque la API de `File` y `Directory` es síncrona)
//! y de forma asíncrona por la orden `fs_call`. Las dos usan `despachar`.
//! Las direcciones son `file:///ruta` (o una ruta simple); los datos binarios viajan en base64.

use base64::{engine::general_purpose::STANDARD as B64, Engine};
use serde_json::{json, Value};
use sha2::Digest;
use std::borrow::Cow;
use std::collections::HashSet;
use std::fs;
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

// ---------- Direcciones ----------

/// De `file:///ruta` (o `ruta`) a una ruta del sistema.
pub fn ruta(direccion: &str) -> PathBuf {
    let sin = direccion.strip_prefix("file://").unwrap_or(direccion);
    let texto = percent_encoding::percent_decode_str(sin).decode_utf8_lossy().to_string();
    #[cfg(windows)]
    {
        let b = texto.as_bytes();
        if b.len() >= 3 && b[0] == b'/' && b[2] == b':' {
            return PathBuf::from(&texto[1..]);
        }
    }
    PathBuf::from(texto)
}

/// De una ruta del sistema a `file:///ruta`.
pub fn direccion(ruta: &Path) -> String {
    let s = ruta.to_string_lossy().replace('\\', "/");
    if s.starts_with('/') {
        format!("file://{s}")
    } else {
        format!("file:///{s}")
    }
}

fn texto<'a>(a: &'a Value, clave: &str) -> Result<&'a str, String> {
    a.get(clave).and_then(|v| v.as_str()).ok_or_else(|| format!("Falta «{clave}»."))
}

fn marca(t: std::io::Result<SystemTime>) -> Value {
    t.ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| json!(d.as_millis() as u64)).unwrap_or(Value::Null)
}

fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}

// ---------- Operaciones ----------

fn copiar_recursivo(origen: &Path, destino: &Path) -> Result<(), String> {
    if origen.is_dir() {
        fs::create_dir_all(destino).map_err(err)?;
        for e in fs::read_dir(origen).map_err(err)?.flatten() {
            copiar_recursivo(&e.path(), &destino.join(e.file_name()))?;
        }
        Ok(())
    } else {
        fs::copy(origen, destino).map(|_| ()).map_err(err)
    }
}

fn borrar(p: &Path) -> Result<(), String> {
    match fs::metadata(p) {
        Ok(m) if m.is_dir() => fs::remove_dir_all(p).map_err(err),
        Ok(_) => fs::remove_file(p).map_err(err),
        Err(_) => Ok(()),
    }
}

fn tamano_carpeta(p: &Path) -> u64 {
    fs::read_dir(p)
        .map(|it| it.flatten().map(|e| match e.metadata() {
            Ok(m) if m.is_dir() => tamano_carpeta(&e.path()),
            Ok(m) => m.len(),
            Err(_) => 0,
        }).sum())
        .unwrap_or(0)
}

fn huella<D: Digest>(p: &Path) -> Result<String, String> {
    let mut f = fs::File::open(p).map_err(err)?;
    let mut h = D::new();
    let mut buf = vec![0u8; 1 << 16];
    loop {
        let n = f.read(&mut buf).map_err(err)?;
        if n == 0 {
            break;
        }
        h.update(&buf[..n]);
    }
    Ok(h.finalize().iter().map(|b| format!("{b:02x}")).collect())
}

fn mover(desde: &Path, hasta: &Path) -> Result<(), String> {
    if fs::rename(desde, hasta).is_ok() {
        return Ok(());
    }
    // Otro disco: se copia y se borra.
    copiar_recursivo(desde, hasta)?;
    borrar(desde)
}

fn preparar_destino(hasta: &Path, sobrescribir: bool) -> Result<(), String> {
    if hasta.exists() {
        if !sobrescribir {
            return Err("El destino ya existe.".into());
        }
        borrar(hasta)?;
    }
    Ok(())
}

fn nombre_seguro(n: &str) -> Result<&str, String> {
    if n.is_empty() || n.contains('/') || n.contains('\\') || n == "." || n == ".." {
        Err("Nombre no válido.".into())
    } else {
        Ok(n)
    }
}

/// Carpeta de `~/Imágenes`, `~/Vídeos` o `~/Música` según el tipo del archivo (lo que en el teléfono es la galería).
fn carpeta_de_medios(mime: &str, subcarpeta: Option<&str>) -> PathBuf {
    let base = if mime.starts_with("video/") {
        dirs::video_dir()
    } else if mime.starts_with("audio/") {
        dirs::audio_dir()
    } else {
        dirs::picture_dir()
    }
    .unwrap_or_else(|| dirs::home_dir().unwrap_or_default());
    let mut dir = base.join("PyroHorns");
    if let Some(sub) = subcarpeta.filter(|s| !s.is_empty()) {
        for parte in sub.split(['/', '\\']).filter(|p| !p.is_empty() && *p != "." && *p != "..") {
            dir = dir.join(parte);
        }
    }
    dir
}

fn descomprimir(archivo: &Path, cache: &Path) -> Result<Value, String> {
    let f = fs::File::open(archivo).map_err(err)?;
    let mut zip = zip::ZipArchive::new(f).map_err(err)?;
    let nombre = archivo.file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_else(|| "zip".into());
    let destino = cache.join("unzip").join(format!("{nombre}-{}", fs::metadata(archivo).map(|m| m.len()).unwrap_or(0)));
    fs::create_dir_all(&destino).map_err(err)?;
    let mut salida = Vec::new();
    for i in 0..zip.len() {
        let mut e = zip.by_index(i).map_err(err)?;
        let Some(relativa) = e.enclosed_name() else { continue };
        if e.is_dir() {
            continue;
        }
        let fuera = destino.join(&relativa);
        if let Some(padre) = fuera.parent() {
            fs::create_dir_all(padre).map_err(err)?;
        }
        let mut out = fs::File::create(&fuera).map_err(err)?;
        std::io::copy(&mut e, &mut out).map_err(err)?;
        salida.push(json!({ "name": relativa.to_string_lossy().replace('\\', "/"), "uri": direccion(&fuera) }));
    }
    Ok(Value::Array(salida))
}

/// Ejecuta una operación de archivos. `cache` es la carpeta de caché de la app.
pub fn despachar(op: &str, a: &Value, cache: &Path) -> Result<Value, String> {
    match op {
        "info" => {
            let p = ruta(texto(a, "path")?);
            Ok(match fs::metadata(&p) {
                Ok(m) => json!({ "exists": true, "isDirectory": m.is_dir(), "size": m.len(), "mtime": marca(m.modified()), "ctime": marca(m.created()) }),
                Err(_) => json!({ "exists": false, "isDirectory": false, "size": 0, "mtime": null, "ctime": null }),
            })
        }
        "read_text" => Ok(json!(String::from_utf8_lossy(&fs::read(ruta(texto(a, "path")?)).map_err(err)?))),
        "read_b64" => Ok(json!(B64.encode(fs::read(ruta(texto(a, "path")?)).map_err(err)?))),
        "read_at" => {
            let mut f = fs::File::open(ruta(texto(a, "path")?)).map_err(err)?;
            f.seek(SeekFrom::Start(a.get("offset").and_then(|v| v.as_u64()).unwrap_or(0))).map_err(err)?;
            let largo = a.get("len").and_then(|v| v.as_u64()).unwrap_or(0);
            let mut datos = Vec::new();
            f.take(largo).read_to_end(&mut datos).map_err(err)?;
            Ok(json!(B64.encode(datos)))
        }
        "write" => {
            let bytes = if texto(a, "enc").unwrap_or("utf8") == "base64" {
                B64.decode(texto(a, "data")?).map_err(err)?
            } else {
                texto(a, "data")?.as_bytes().to_vec()
            };
            let anexar = a.get("append").and_then(|v| v.as_bool()).unwrap_or(false);
            let mut o = fs::OpenOptions::new();
            o.create(true);
            if anexar { o.append(true); } else { o.write(true).truncate(true); }
            o.open(ruta(texto(a, "path")?)).map_err(err)?.write_all(&bytes).map_err(err)?;
            Ok(Value::Null)
        }
        "write_at" => {
            let bytes = B64.decode(texto(a, "data")?).map_err(err)?;
            let mut f = fs::OpenOptions::new().create(true).write(true).truncate(false).open(ruta(texto(a, "path")?)).map_err(err)?;
            f.seek(SeekFrom::Start(a.get("offset").and_then(|v| v.as_u64()).unwrap_or(0))).map_err(err)?;
            f.write_all(&bytes).map_err(err)?;
            Ok(Value::Null)
        }
        "delete" => borrar(&ruta(texto(a, "path")?)).map(|_| Value::Null),
        "mkdir" => {
            let p = ruta(texto(a, "path")?);
            let marcado = |k: &str| a.get(k).and_then(|v| v.as_bool()).unwrap_or(false);
            if p.is_dir() {
                if marcado("idempotent") { return Ok(Value::Null); }
                if marcado("overwrite") { borrar(&p)?; } else { return Err("La carpeta ya existe.".into()); }
            }
            let creada = if marcado("intermediates") { fs::create_dir_all(&p) } else { fs::create_dir(&p) };
            creada.map_err(err)?;
            Ok(Value::Null)
        }
        "create_file" => {
            let p = ruta(texto(a, "path")?);
            let marcado = |k: &str| a.get(k).and_then(|v| v.as_bool()).unwrap_or(false);
            if marcado("intermediates") {
                if let Some(padre) = p.parent() { fs::create_dir_all(padre).map_err(err)?; }
            }
            if p.exists() && !marcado("overwrite") { return Err("El archivo ya existe.".into()); }
            fs::File::create(&p).map_err(err)?;
            Ok(Value::Null)
        }
        "list" => {
            let mut v: Vec<(String, bool, PathBuf)> = fs::read_dir(ruta(texto(a, "path")?))
                .map_err(err)?
                .flatten()
                .map(|e| (e.file_name().to_string_lossy().to_string(), e.path().is_dir(), e.path()))
                .collect();
            v.sort_by(|x, y| x.0.cmp(&y.0));
            Ok(Value::Array(v.into_iter().map(|(_, dir, p)| json!({ "isDirectory": dir, "uri": direccion(&p) })).collect()))
        }
        "copy" | "move" => {
            let (desde, hasta) = (ruta(texto(a, "from")?), ruta(texto(a, "to")?));
            preparar_destino(&hasta, a.get("overwrite").and_then(|v| v.as_bool()).unwrap_or(false))?;
            if op == "copy" { copiar_recursivo(&desde, &hasta)?; } else { mover(&desde, &hasta)?; }
            Ok(Value::Null)
        }
        "rename" => {
            let p = ruta(texto(a, "path")?);
            let nuevo = p.with_file_name(nombre_seguro(texto(a, "newName")?)?);
            fs::rename(&p, &nuevo).map_err(err)?;
            Ok(json!(direccion(&nuevo)))
        }
        "digest" => {
            let p = ruta(texto(a, "path")?);
            Ok(json!(match texto(a, "algo")? {
                "MD5" => huella::<md5::Md5>(&p)?,
                "SHA-1" => huella::<sha1::Sha1>(&p)?,
                "SHA-256" => huella::<sha2::Sha256>(&p)?,
                "SHA-384" => huella::<sha2::Sha384>(&p)?,
                "SHA-512" => huella::<sha2::Sha512>(&p)?,
                otro => return Err(format!("Algoritmo no admitido: {otro}")),
            }))
        }
        "dir_size" => Ok(json!(tamano_carpeta(&ruta(texto(a, "path")?)))),
        "unzip" => descomprimir(&ruta(texto(a, "path")?), cache),
        "save_media" => {
            let origen = ruta(texto(a, "path")?);
            let dir = carpeta_de_medios(texto(a, "mime").unwrap_or(""), a.get("folder").and_then(|v| v.as_str()));
            fs::create_dir_all(&dir).map_err(err)?;
            let nombre = origen.file_name().ok_or("Archivo sin nombre.")?.to_os_string();
            let mut destino = dir.join(&nombre);
            let mut n = 1;
            while destino.exists() {
                let base = Path::new(&nombre).file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
                let ext = Path::new(&nombre).extension().map(|s| format!(".{}", s.to_string_lossy())).unwrap_or_default();
                destino = dir.join(format!("{base} ({n}){ext}"));
                n += 1;
            }
            fs::copy(&origen, &destino).map_err(err)?;
            Ok(json!(direccion(&destino)))
        }
        "mem_info" | "reset_peak" | "cpu_info" | "device_status" | "device_model" | "is_charging" | "diag_append" | "diag_text_append" | "diag_read" | "diag_clear"
        | "diag_texts_clear" | "diag_full" | "work_start" | "work_stop" | "work_is" | "screen_on" => crate::sistema::despachar(op, a),
        "listen_once" | "listen_stop" | "listen_discard" | "voices_dir" | "dictation_dir" | "voice_extract" | "dictation_extract" | "voice_prune" | "voice_delete" | "voice_stop" | "voice_speak" | "voice_measure" | "voice_to_file" => crate::voz::despachar(op, a),
        "opencode_info" | "opencode_extract" | "opencode_start" | "opencode_status" | "opencode_stop" | "opencode_config" | "proyectos_listar" | "proyecto_nuevo" | "proyecto_clonar" => crate::opencode::despachar(op, a),
        "agentes_info" | "proc_run" | "agent_start" | "agent_send" | "agent_send_raw" | "agent_running" | "agent_stop" | "pty_open" | "pty_write" | "pty_resize" | "pty_close" => crate::procesos::despachar(op, a),
        "read_document" | "pdf_pages" | "pdf_render" | "ocr_image" | "ocr_page" => crate::documentos::despachar(op, a, cache),
        otro => Err(format!("Operación de archivos desconocida: {otro}")),
    }
}

// ---------- Protocolo síncrono `pyrofs` ----------

const ORIGENES: [&str; 3] = ["tauri://localhost", "http://tauri.localhost", "https://tauri.localhost"];

/// Responde a una petición del protocolo `pyrofs`. Solo contesta a la propia interfaz de la app (su origen).
pub fn responder_http(peticion: tauri::http::Request<Vec<u8>>, cache: &Path) -> tauri::http::Response<Cow<'static, [u8]>> {
    let origen = peticion.headers().get("origin").and_then(|v| v.to_str().ok()).unwrap_or("").to_string();
    let hecho = |estado: u16, cuerpo: Vec<u8>| {
        tauri::http::Response::builder()
            .status(estado)
            .header("Access-Control-Allow-Origin", origen.as_str())
            .header("Access-Control-Allow-Methods", "POST, OPTIONS")
            .header("Access-Control-Allow-Headers", "*")
            .header("Content-Type", "application/json")
            .body(Cow::Owned(cuerpo))
            .unwrap()
    };
    if !ORIGENES.contains(&origen.as_str()) {
        return tauri::http::Response::builder().status(403).body(Cow::Borrowed(&b""[..])).unwrap();
    }
    if peticion.method() == tauri::http::Method::OPTIONS {
        return hecho(204, Vec::new());
    }
    let resultado = serde_json::from_slice::<Value>(peticion.body())
        .map_err(err)
        .and_then(|v| despachar(v.get("op").and_then(|o| o.as_str()).unwrap_or(""), v.get("args").unwrap_or(&Value::Null), cache));
    let cuerpo = match resultado {
        Ok(v) => json!({ "ok": true, "v": v }),
        Err(e) => json!({ "ok": false, "e": e }),
    };
    hecho(200, cuerpo.to_string().into_bytes())
}

// ---------- Descargas ----------

#[derive(Default)]
pub struct Descargas {
    canceladas: Mutex<HashSet<String>>,
}

impl Descargas {
    pub fn cancelar(&self, id: &str) {
        self.canceladas.lock().unwrap().insert(id.to_string());
    }

    fn cancelada(&self, id: &str) -> bool {
        self.canceladas.lock().unwrap().contains(id)
    }

    fn olvidar(&self, id: &str) {
        self.canceladas.lock().unwrap().remove(id);
    }

    /// Baja `url` a `destino` (un archivo, o una carpeta: entonces el nombre sale de la dirección). `avance(hecho, total)` se llama al recibir datos.
    pub async fn bajar(&self, url: &str, destino: &str, id: &str, sobrescribir: bool, avance: impl Fn(u64, u64) + Send + Sync) -> Result<String, String> {
        use futures_util::StreamExt;
        use tokio::io::AsyncWriteExt;
        if !(url.starts_with("https://") || url.starts_with("http://")) {
            return Err("Solo se descarga de direcciones http o https.".into());
        }
        let mut final_ = ruta(destino);
        if final_.is_dir() {
            let nombre = url.split(['?', '#']).next().unwrap_or(url).rsplit('/').next().filter(|n| !n.is_empty()).unwrap_or("descarga");
            final_ = final_.join(nombre_seguro(nombre)?);
        }
        if final_.exists() && !sobrescribir {
            return Err("DestinationAlreadyExists".into());
        }
        let parcial = final_.with_file_name(format!("{}.part", final_.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default()));
        let resultado: Result<(), String> = async {
            let respuesta = reqwest::get(url).await.map_err(err)?;
            if !respuesta.status().is_success() {
                return Err(format!("UnableToDownload: {}", respuesta.status().as_u16()));
            }
            let total = respuesta.content_length().unwrap_or(0);
            let mut salida = tokio::fs::File::create(&parcial).await.map_err(err)?;
            let mut flujo = respuesta.bytes_stream();
            let mut hecho = 0u64;
            while let Some(trozo) = flujo.next().await {
                if self.cancelada(id) {
                    return Err("Descarga cancelada.".into());
                }
                let trozo = trozo.map_err(err)?;
                salida.write_all(&trozo).await.map_err(err)?;
                hecho += trozo.len() as u64;
                avance(hecho, total);
            }
            salida.flush().await.map_err(err)?;
            drop(salida);
            tokio::fs::rename(&parcial, &final_).await.map_err(err)
        }
        .await;
        self.olvidar(id);
        if resultado.is_err() {
            let _ = tokio::fs::remove_file(&parcial).await;
        }
        resultado.map(|_| direccion(&final_))
    }
}

#[cfg(test)]
mod pruebas {
    use super::*;

    fn temporal(nombre: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("pyrohorns-{nombre}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn direcciones_de_ida_y_vuelta() {
        assert_eq!(ruta("file:///tmp/a%20b.txt"), PathBuf::from("/tmp/a b.txt"));
        assert_eq!(ruta("/tmp/x"), PathBuf::from("/tmp/x"));
        assert_eq!(direccion(Path::new("/tmp/x")), "file:///tmp/x");
    }

    #[test]
    fn escribe_lee_copia_mueve_y_borra() {
        let d = temporal("ops");
        let c = d.join("cache");
        let f = direccion(&d.join("a.txt"));
        despachar("write", &json!({ "path": f, "data": "hola" }), &c).unwrap();
        assert_eq!(despachar("read_text", &json!({ "path": f }), &c).unwrap(), json!("hola"));
        despachar("write", &json!({ "path": f, "data": " mundo", "append": true }), &c).unwrap();
        assert_eq!(despachar("read_text", &json!({ "path": f }), &c).unwrap(), json!("hola mundo"));
        let g = direccion(&d.join("b.txt"));
        despachar("copy", &json!({ "from": f, "to": g }), &c).unwrap();
        assert!(despachar("copy", &json!({ "from": f, "to": g }), &c).is_err());
        despachar("move", &json!({ "from": g, "to": direccion(&d.join("c.txt")) }), &c).unwrap();
        assert_eq!(despachar("info", &json!({ "path": g }), &c).unwrap()["exists"], json!(false));
        despachar("delete", &json!({ "path": direccion(&d) }), &c).unwrap();
        assert!(!d.exists());
    }

    #[test]
    fn huellas_conocidas() {
        let d = temporal("huella");
        let f = direccion(&d.join("a.txt"));
        despachar("write", &json!({ "path": f, "data": "abc" }), &d).unwrap();
        assert_eq!(despachar("digest", &json!({ "path": f, "algo": "SHA-256" }), &d).unwrap(), json!("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"));
        assert_eq!(despachar("digest", &json!({ "path": f, "algo": "MD5" }), &d).unwrap(), json!("900150983cd24fb0d6963f7d28e17f72"));
        let _ = fs::remove_dir_all(d);
    }

    #[test]
    fn lee_y_escribe_en_una_posicion() {
        let d = temporal("pos");
        let f = direccion(&d.join("a.bin"));
        despachar("write", &json!({ "path": f, "data": B64.encode(b"0123456789"), "enc": "base64" }), &d).unwrap();
        despachar("write_at", &json!({ "path": f, "offset": 2, "data": B64.encode(b"XY") }), &d).unwrap();
        let leido = despachar("read_at", &json!({ "path": f, "offset": 1, "len": 4 }), &d).unwrap();
        assert_eq!(B64.decode(leido.as_str().unwrap()).unwrap(), b"1XY4");
        let _ = fs::remove_dir_all(d);
    }

    #[test]
    fn una_carpeta_no_se_crea_dos_veces_sin_permiso() {
        let d = temporal("mk");
        let sub = direccion(&d.join("x"));
        despachar("mkdir", &json!({ "path": sub }), &d).unwrap();
        assert!(despachar("mkdir", &json!({ "path": sub }), &d).is_err());
        assert!(despachar("mkdir", &json!({ "path": sub, "idempotent": true }), &d).is_ok());
        let _ = fs::remove_dir_all(d);
    }

    #[test]
    fn rechaza_nombres_que_salen_de_la_carpeta() {
        assert!(nombre_seguro("../x").is_err());
        assert!(nombre_seguro("a/b").is_err());
        assert!(nombre_seguro("ok.txt").is_ok());
    }
}
