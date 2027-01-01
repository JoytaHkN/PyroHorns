//! Modelos, motor llama.cpp y descargas (lo mismo que hace desktop/main.js en Electron).

use futures_util::StreamExt;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};
use tokio::io::AsyncWriteExt;

const PUERTO: u16 = 8808;

#[derive(Serialize, Clone)]
pub struct Modelo {
    name: String,
    bytes: u64,
    vision: bool,
}

#[derive(Serialize)]
pub struct Modelos {
    dir: String,
    files: Vec<Modelo>,
    secure: bool,
}

#[derive(Serialize, Clone)]
pub struct Avance {
    file: String,
    done: u64,
    total: u64,
}

#[derive(Serialize)]
pub struct Estado {
    running: bool,
    ready: bool,
    model: String,
    log: String,
    progress: Option<Avance>,
}

pub struct Motor {
    config: PathBuf,
    recursos: PathBuf,
    seguro: bool,
    hijo: Mutex<Option<Child>>,
    modelo: Mutex<String>,
    registro: Arc<Mutex<String>>,
    avance: Mutex<Option<Avance>>,
}

fn leer_config(archivo: &Path) -> serde_json::Map<String, serde_json::Value> {
    fs::read_to_string(archivo)
        .ok()
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or_default()
}

/// El nombre base de un modelo o de su mmproj, sin prefijo ni cuantización, para emparejarlos.
pub fn nombre_base(nombre: &str) -> String {
    let mut s = nombre.to_lowercase();
    if let Some(resto) = s.strip_prefix("mmproj") {
        s = resto.trim_start_matches(['-', '_', '.']).to_string();
    }
    if let Some(resto) = s.strip_suffix(".gguf") {
        s = resto.to_string();
    }
    for _ in 0..2 {
        s = quitar_cuantizacion(&s);
    }
    s
}

fn es_cuantizacion(t: &str) -> bool {
    if ["f16", "f32", "bf16", "fp16"].contains(&t) {
        return true;
    }
    let mut c = t.chars();
    c.next() == Some('q') && c.next().is_some_and(|d| d.is_ascii_digit()) && t.chars().all(|x| x.is_ascii_alphanumeric() || x == '_')
}

fn quitar_cuantizacion(s: &str) -> String {
    for (i, ch) in s.char_indices() {
        if matches!(ch, '-' | '_' | '.') && es_cuantizacion(&s[i + ch.len_utf8()..]) {
            return s[..i].to_string();
        }
    }
    s.to_string()
}

/// El complemento de visión (mmproj) de un modelo: el `mmproj*.gguf` que comparte su nombre base.
pub fn buscar_mmproj(carpeta: &Path, modelo: &str) -> Option<String> {
    let mio = nombre_base(modelo);
    let mut candidatos: Vec<String> = fs::read_dir(carpeta)
        .ok()?
        .filter_map(|e| e.ok()?.file_name().into_string().ok())
        .filter(|n| n.to_lowercase().starts_with("mmproj") && n.to_lowercase().ends_with(".gguf"))
        .collect();
    candidatos.sort();
    candidatos.into_iter().find(|n| {
        let b = nombre_base(n);
        b == mio || b.contains(&mio) || mio.contains(&b)
    })
}

fn acumular(registro: &Arc<Mutex<String>>, texto: &str) {
    let mut r = registro.lock().unwrap();
    r.push_str(texto);
    if r.len() > 4000 {
        let mut corte = r.len() - 2000;
        while !r.is_char_boundary(corte) {
            corte += 1;
        }
        *r = r[corte..].to_string();
    }
}

fn vigilar(mut flujo: impl Read + Send + 'static, registro: Arc<Mutex<String>>) {
    std::thread::spawn(move || {
        let mut buf = [0u8; 2048];
        while let Ok(n) = flujo.read(&mut buf) {
            if n == 0 {
                break;
            }
            acumular(&registro, &String::from_utf8_lossy(&buf[..n]));
        }
    });
}

impl Motor {
    pub fn nuevo(config: PathBuf, recursos: PathBuf, seguro: bool) -> Self {
        Self {
            config,
            recursos,
            seguro,
            hijo: Mutex::new(None),
            modelo: Mutex::new(String::new()),
            registro: Arc::new(Mutex::new(String::new())),
            avance: Mutex::new(None),
        }
    }

    pub fn carpeta_modelos(&self) -> PathBuf {
        leer_config(&self.config)
            .get("dir")
            .and_then(|v| v.as_str())
            .map(PathBuf::from)
            .unwrap_or_else(|| dirs::home_dir().unwrap_or_default().join("PyroHorns").join("modelos"))
    }

    pub fn recordar(&self, clave: &str, valor: serde_json::Value) {
        let mut c = leer_config(&self.config);
        c.insert(clave.to_string(), valor);
        if let Some(dir) = self.config.parent() {
            let _ = fs::create_dir_all(dir);
        }
        let _ = fs::write(&self.config, serde_json::Value::Object(c).to_string());
    }

    pub fn ultimo_modelo(&self) -> Option<String> {
        leer_config(&self.config).get("model").and_then(|v| v.as_str()).map(String::from)
    }

    pub fn listar(&self) -> Result<Modelos, String> {
        let dir = self.carpeta_modelos();
        fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let mut files = Vec::new();
        for e in fs::read_dir(&dir).map_err(|e| e.to_string())?.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            let baja = name.to_lowercase();
            if baja.ends_with(".gguf") && !baja.starts_with("mmproj") {
                let bytes = e.metadata().map(|m| m.len()).unwrap_or(0);
                files.push(Modelo { vision: buscar_mmproj(&dir, &name).is_some(), name, bytes });
            }
        }
        files.sort_by(|a, b| a.name.cmp(&b.name));
        Ok(Modelos { dir: dir.to_string_lossy().to_string(), files, secure: self.seguro })
    }

    pub fn parar(&self) {
        if let Some(mut hijo) = self.hijo.lock().unwrap().take() {
            let _ = hijo.kill();
            let _ = hijo.wait();
        }
        self.modelo.lock().unwrap().clear();
    }

    pub fn iniciar(&self, archivo: &str) -> Result<(), String> {
        let nombre = Path::new(archivo).file_name().ok_or("Nombre de modelo no válido.")?.to_string_lossy().to_string();
        let carpeta = self.carpeta_modelos();
        let modelo = carpeta.join(&nombre);
        if !modelo.exists() {
            return Err("Ese modelo ya no está en la carpeta.".into());
        }
        self.parar();
        self.registro.lock().unwrap().clear();
        let dir = self.recursos.join("llama");
        let windows = cfg!(windows);
        let mut cmd = Command::new(dir.join(if windows { "llama-server.exe" } else { "llama-server" }));
        cmd.arg("-m").arg(&modelo);
        if let Some(mm) = buscar_mmproj(&carpeta, &nombre) {
            cmd.arg("--mmproj").arg(carpeta.join(mm));
        }
        cmd.args(["--host", "127.0.0.1", "--port", &PUERTO.to_string(), "-c", "16384", "-ngl", "99", "--jinja"]);
        // En Windows las DLL del motor se buscan por PATH; en Linux, por LD_LIBRARY_PATH.
        if windows {
            let previo = std::env::var_os("PATH").unwrap_or_default();
            let mut rutas = vec![dir.clone()];
            rutas.extend(std::env::split_paths(&previo));
            if let Ok(nuevo) = std::env::join_paths(rutas) {
                cmd.env("PATH", nuevo);
            }
        } else {
            cmd.env("LD_LIBRARY_PATH", &dir);
        }
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x0800_0000); // sin ventana de consola
        }
        cmd.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
        let mut hijo = cmd.spawn().map_err(|e| {
            acumular(&self.registro, &e.to_string());
            format!("No se pudo arrancar el motor: {e}")
        })?;
        if let Some(o) = hijo.stdout.take() {
            vigilar(o, self.registro.clone());
        }
        if let Some(e) = hijo.stderr.take() {
            vigilar(e, self.registro.clone());
        }
        *self.hijo.lock().unwrap() = Some(hijo);
        *self.modelo.lock().unwrap() = nombre.clone();
        self.recordar("model", serde_json::Value::String(nombre));
        Ok(())
    }

    pub async fn estado(&self) -> Estado {
        let running = {
            let mut g = self.hijo.lock().unwrap();
            match g.as_mut() {
                Some(h) => match h.try_wait() {
                    Ok(None) => true,
                    _ => {
                        *g = None;
                        false
                    }
                },
                None => false,
            }
        };
        let ready = match reqwest::Client::builder().timeout(std::time::Duration::from_secs(2)).build() {
            Ok(c) => c.get(format!("http://127.0.0.1:{PUERTO}/health")).send().await.map(|r| r.status().is_success()).unwrap_or(false),
            Err(_) => false,
        };
        let log = self.registro.lock().unwrap().trim().lines().rev().take(6).collect::<Vec<_>>().into_iter().rev().collect::<Vec<_>>().join("\n");
        Estado { running, ready, model: self.modelo.lock().unwrap().clone(), log, progress: self.avance.lock().unwrap().clone() }
    }

    pub async fn descargar(&self, url: &str, archivo: &str, sha256: &str) -> Result<serde_json::Value, String> {
        if !url.starts_with("https://huggingface.co/") {
            return Err("Solo se descarga de Hugging Face.".into());
        }
        let nombre = Path::new(archivo).file_name().ok_or("Nombre de archivo no válido.")?.to_string_lossy().to_string();
        let destino = self.carpeta_modelos().join(&nombre);
        let parcial = destino.with_file_name(format!("{nombre}.part"));
        tokio::fs::create_dir_all(destino.parent().unwrap_or(Path::new("."))).await.map_err(|e| e.to_string())?;
        let resultado = self.bajar(url, archivo, &parcial, &destino).await;
        *self.avance.lock().unwrap() = None;
        if resultado.is_err() {
            let _ = tokio::fs::remove_file(&parcial).await;
        }
        let huella = resultado?;
        Ok(serde_json::json!({ "verified": sha256.is_empty() || huella.eq_ignore_ascii_case(sha256) }))
    }

    async fn bajar(&self, url: &str, archivo: &str, parcial: &Path, destino: &Path) -> Result<String, String> {
        let respuesta = reqwest::get(url).await.map_err(|e| e.to_string())?;
        if !respuesta.status().is_success() {
            return Err(format!("Hugging Face respondió {}.", respuesta.status().as_u16()));
        }
        let total = respuesta.content_length().unwrap_or(0);
        let mut salida = tokio::fs::File::create(parcial).await.map_err(|e| e.to_string())?;
        let mut hash = Sha256::new();
        let mut hecho = 0u64;
        let mut flujo = respuesta.bytes_stream();
        while let Some(trozo) = flujo.next().await {
            let trozo = trozo.map_err(|e| e.to_string())?;
            hash.update(&trozo);
            salida.write_all(&trozo).await.map_err(|e| e.to_string())?;
            hecho += trozo.len() as u64;
            *self.avance.lock().unwrap() = Some(Avance { file: archivo.to_string(), done: hecho, total });
        }
        salida.flush().await.map_err(|e| e.to_string())?;
        drop(salida);
        tokio::fs::rename(parcial, destino).await.map_err(|e| e.to_string())?;
        Ok(format!("{:x}", hash.finalize()))
    }
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn quita_prefijo_y_cuantizacion() {
        assert_eq!(nombre_base("mmproj-Qwen2-VL-7B-f16.gguf"), "qwen2-vl-7b");
        assert_eq!(nombre_base("Qwen2-VL-7B-Q4_K_M.gguf"), "qwen2-vl-7b");
        assert_eq!(nombre_base("modelo.gguf"), "modelo");
    }

    #[test]
    fn reconoce_cuantizaciones() {
        assert!(es_cuantizacion("q4_k_m"));
        assert!(es_cuantizacion("f16"));
        assert!(!es_cuantizacion("quantum"));
        assert!(!es_cuantizacion("7b"));
    }

    #[test]
    fn el_registro_se_recorta_sin_romper_letras() {
        let r = Arc::new(Mutex::new(String::new()));
        for _ in 0..3000 {
            acumular(&r, "ñandú ");
        }
        assert!(r.lock().unwrap().len() <= 4000);
    }
}
