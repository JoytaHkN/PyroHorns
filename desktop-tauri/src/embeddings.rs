//! Vectores de texto para «Mis documentos» en el escritorio: un segundo `llama-server` (con `--embedding`) en su propio puerto,
//! que se enciende al pedir vectores y se apaga con `embed_free` o al cerrar la app.

use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;

const PUERTO: u16 = 8809;
const LOTE: usize = 16;

static RECURSOS: OnceLock<PathBuf> = OnceLock::new();
static SERVIDOR: Mutex<Option<(String, Child)>> = Mutex::new(None);

pub fn configurar(recursos: PathBuf) {
    let _ = RECURSOS.set(recursos);
}

/// De la respuesta de `/v1/embeddings` a los vectores, en el orden de `index`.
pub fn vectores_de(respuesta: &Value) -> Result<Vec<Vec<f32>>, String> {
    let datos = respuesta.get("data").and_then(|d| d.as_array()).ok_or("El servidor de vectores no contestó como se esperaba.")?;
    let mut filas: Vec<(u64, Vec<f32>)> = Vec::new();
    for (i, d) in datos.iter().enumerate() {
        let v = d.get("embedding").and_then(|e| e.as_array()).ok_or("Falta un vector en la respuesta.")?;
        filas.push((d.get("index").and_then(|x| x.as_u64()).unwrap_or(i as u64), v.iter().map(|n| n.as_f64().unwrap_or(0.0) as f32).collect()));
    }
    filas.sort_by_key(|f| f.0);
    Ok(filas.into_iter().map(|f| f.1).collect())
}

pub fn parar() {
    if let Ok(mut g) = SERVIDOR.lock() {
        if let Some((_, mut hijo)) = g.take() {
            let _ = hijo.kill();
            let _ = hijo.wait();
        }
    }
}

fn encender(modelo: &str, hilos: u64) -> Result<(), String> {
    let mut g = SERVIDOR.lock().map_err(|_| "Servidor de vectores ocupado.".to_string())?;
    if let Some((actual, hijo)) = g.as_mut() {
        if actual == modelo && hijo.try_wait().map(|e| e.is_none()).unwrap_or(false) {
            return Ok(());
        }
    }
    if let Some((_, mut viejo)) = g.take() {
        let _ = viejo.kill();
        let _ = viejo.wait();
    }
    if !Path::new(modelo).is_file() {
        return Err("Falta el modelo de búsqueda (Mis documentos → Descargar).".into());
    }
    let dir = RECURSOS.get().ok_or("El motor no está configurado.")?.join("llama");
    let windows = cfg!(windows);
    let mut cmd = Command::new(dir.join(if windows { "llama-server.exe" } else { "llama-server" }));
    cmd.args(["-m", modelo, "--embedding", "--host", "127.0.0.1", "--port", &PUERTO.to_string(), "-c", "2048", "-ngl", "0", "-t", &hilos.clamp(1, 16).to_string()]);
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
        cmd.creation_flags(0x0800_0000);
    }
    let hijo = cmd.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn().map_err(|e| format!("No se pudo arrancar el servidor de vectores: {e}"))?;
    *g = Some((modelo.to_string(), hijo));
    Ok(())
}

/// Los vectores de cada texto, en el mismo orden. Enciende el servidor si hace falta y espera a que esté listo.
pub async fn vectores(modelo: &str, textos: &[String], hilos: u64) -> Result<Vec<Vec<f32>>, String> {
    encender(modelo, hilos)?;
    let cliente = reqwest::Client::builder().timeout(Duration::from_secs(180)).build().map_err(|e| e.to_string())?;
    let base = format!("http://127.0.0.1:{PUERTO}");
    let mut listo = false;
    for _ in 0..120 {
        if cliente.get(format!("{base}/health")).send().await.map(|r| r.status().is_success()).unwrap_or(false) {
            listo = true;
            break;
        }
        tokio::time::sleep(Duration::from_millis(500)).await;
    }
    if !listo {
        return Err("El servidor de vectores no arrancó a tiempo.".into());
    }
    let mut todos = Vec::with_capacity(textos.len());
    for lote in textos.chunks(LOTE) {
        let r = cliente.post(format!("{base}/v1/embeddings")).json(&json!({ "input": lote })).send().await.map_err(|e| e.to_string())?;
        if !r.status().is_success() {
            return Err(format!("El servidor de vectores respondió {}.", r.status().as_u16()));
        }
        todos.extend(vectores_de(&r.json::<Value>().await.map_err(|e| e.to_string())?)?);
    }
    Ok(todos)
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn los_vectores_salen_en_orden() {
        let r = json!({ "data": [ { "index": 1, "embedding": [0.5, 0.25] }, { "index": 0, "embedding": [1.0, 2.0] } ] });
        assert_eq!(vectores_de(&r).unwrap(), vec![vec![1.0, 2.0], vec![0.5, 0.25]]);
    }

    #[test]
    fn una_respuesta_rara_da_error() {
        assert!(vectores_de(&json!({ "error": "x" })).is_err());
        assert!(vectores_de(&json!({ "data": [ {} ] })).is_err());
    }
}
