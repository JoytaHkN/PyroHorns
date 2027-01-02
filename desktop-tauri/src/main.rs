// PyroHorns en el computador (Tauri): la misma interfaz (export web de Expo) con el motor llama.cpp al lado.
// Sustituye poco a poco a desktop/ (Electron); ver docs/planes/escritorio-rust-auditoria.md.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod almacen;
mod archivos;
mod documentos;
mod embeddings;
mod sistema;
mod motor;
mod dictado;
mod opencode;
mod procesos;
mod voz;

use almacen::Almacen;
use motor::{Estado, Modelos, Motor};
use archivos::Descargas;
use std::path::PathBuf;
use tauri::{AppHandle, Emitter, Manager, RunEvent, State, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_dialog::{DialogExt, MessageDialogKind};
use tauri_plugin_opener::OpenerExt;

const PUENTE: &str = include_str!("puente.js");

#[tauri::command]
fn store_set(almacen: State<'_, Almacen>, key: String, value: String) -> Result<(), String> {
    almacen.poner(&key, &value)
}

#[tauri::command]
fn models(motor: State<'_, Motor>) -> Result<Modelos, String> {
    motor.listar()
}

#[tauri::command]
async fn choose_folder(app: AppHandle, motor: State<'_, Motor>) -> Result<Modelos, String> {
    let elegida = app.dialog().file().set_directory(motor.carpeta_modelos()).blocking_pick_folder();
    if let Some(ruta) = elegida {
        let ruta = ruta.into_path().map_err(|e| e.to_string())?;
        motor.recordar("dir", serde_json::Value::String(ruta.to_string_lossy().to_string()));
    }
    motor.listar()
}

#[tauri::command]
fn engine_start(motor: State<'_, Motor>, file: String) -> Result<(), String> {
    motor.iniciar(&file)
}

#[tauri::command]
fn engine_stop(motor: State<'_, Motor>) {
    motor.parar();
}

#[tauri::command]
async fn engine_status(motor: State<'_, Motor>) -> Result<Estado, String> {
    Ok(motor.estado().await)
}

#[tauri::command]
async fn download(motor: State<'_, Motor>, url: String, file: String, sha256: String) -> Result<serde_json::Value, String> {
    motor.descargar(&url, &file, &sha256).await
}

#[tauri::command]
fn open_external(app: AppHandle, url: String) -> Result<(), String> {
    let baja = url.to_lowercase();
    if !["http://", "https://", "tel:", "mailto:"].iter().any(|p| baja.starts_with(p)) {
        return Err("Dirección no permitida.".into());
    }
    app.opener().open_url(url, None::<&str>).map_err(|e| e.to_string())
}


/// Carpeta de caché de la app (la usan las operaciones de archivos que descomprimen).
struct Cache(PathBuf);

#[tauri::command]
async fn fs_call(cache: State<'_, Cache>, op: String, args: serde_json::Value) -> Result<serde_json::Value, String> {
    let cache = cache.0.clone();
    // Los vectores esperan a un servidor por HTTP: van en asíncrono; el resto de operaciones, en un hilo aparte.
    if op == "embed_texts" {
        let modelo = args.get("model").and_then(|v| v.as_str()).ok_or("Falta el modelo.")?.to_string();
        let textos: Vec<String> = args.get("texts").and_then(|v| v.as_array()).map(|a| a.iter().filter_map(|t| t.as_str().map(String::from)).collect()).unwrap_or_default();
        let hilos = args.get("threads").and_then(|v| v.as_u64()).unwrap_or(4);
        return embeddings::vectores(&archivos::ruta(&modelo).to_string_lossy(), &textos, hilos).await.map(|v| serde_json::json!(v));
    }
    if op == "embed_free" {
        embeddings::parar();
        return Ok(serde_json::Value::Null);
    }
    tauri::async_runtime::spawn_blocking(move || archivos::despachar(&op, &args, &cache)).await.map_err(|e| e.to_string())?
}

#[tauri::command]
async fn fs_download(app: AppHandle, descargas: State<'_, Descargas>, url: String, dest: String, uuid: String, idempotent: bool) -> Result<String, String> {
    let (emisor, ruta) = (app.clone(), dest.clone());
    let id = uuid.clone();
    descargas
        .bajar(&url, &dest, &uuid, idempotent, move |done, total| {
            let _ = emisor.emit("pyro-download", serde_json::json!({ "uuid": id, "path": ruta, "done": done, "total": total }));
        })
        .await
}

#[tauri::command]
fn fs_cancel(descargas: State<'_, Descargas>, uuid: String) {
    descargas.cancelar(&uuid);
}

/// Elige una carpeta; devuelve su dirección, o `None` si se cancela.
#[tauri::command]
async fn pick_folder(app: AppHandle, initial: Option<String>) -> Result<Option<String>, String> {
    let mut dialogo = app.dialog().file();
    if let Some(inicio) = initial.filter(|i| !i.is_empty()) {
        dialogo = dialogo.set_directory(archivos::ruta(&inicio));
    }
    match dialogo.blocking_pick_folder() {
        Some(r) => Ok(Some(archivos::direccion(&r.into_path().map_err(|e| e.to_string())?))),
        None => Ok(None),
    }
}

/// Elige uno o varios archivos; devuelve sus direcciones (vacío si se cancela).
#[tauri::command]
async fn pick_file(app: AppHandle, multiple: bool) -> Result<Vec<String>, String> {
    let dialogo = app.dialog().file();
    let elegidos = if multiple { dialogo.blocking_pick_files().unwrap_or_default() } else { dialogo.blocking_pick_file().into_iter().collect() };
    elegidos.into_iter().map(|r| r.into_path().map(|p| archivos::direccion(&p)).map_err(|e| e.to_string())).collect()
}

#[tauri::command]
fn open_path(app: AppHandle, path: String) -> Result<(), String> {
    app.opener().open_path(archivos::ruta(&path).to_string_lossy().to_string(), None::<&str>).map_err(|e| e.to_string())
}

/// «Compartir» en el escritorio: se muestra el archivo en su carpeta para adjuntarlo donde haga falta.
#[tauri::command]
fn reveal_path(app: AppHandle, path: String) -> Result<(), String> {
    app.opener().reveal_item_in_dir(archivos::ruta(&path)).map_err(|e| e.to_string())
}

fn main() {
    // WebKitGTK dibuja la ventana en blanco con algunos controladores gráficos (NVIDIA, Wayland, sin aceleración); este modo es el seguro.
    #[cfg(target_os = "linux")]
    if std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none() {
        std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
    }
    let mut builder = tauri::Builder::default();
    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(ventana) = app.get_webview_window("main") {
                let _ = ventana.set_focus();
            }
        }));
    }
    builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .register_asynchronous_uri_scheme_protocol("pyrofs", |ctx, peticion, respuesta| {
            let cache = ctx.app_handle().state::<Cache>().0.clone();
            std::thread::spawn(move || respuesta.respond(archivos::responder_http(peticion, &cache)));
        })
        .setup(|app| {
            let datos = app.path().app_data_dir()?;
            let almacen = match Almacen::abrir(&datos) {
                Ok(a) => a,
                Err(mensaje) => {
                    app.dialog().message(mensaje).title("PyroHorns").kind(MessageDialogKind::Error).blocking_show();
                    std::process::exit(1);
                }
            };
            let motor = Motor::nuevo(datos.join("motor.json"), app.path().resource_dir()?, almacen.seguro());
            let cache = app.path().app_cache_dir()?;
            let documentos = datos.join("documentos");
            let _ = std::fs::create_dir_all(&documentos);
            let _ = std::fs::create_dir_all(&cache);
            let rutas = serde_json::json!({
                "document": archivos::direccion(&documentos),
                "cache": archivos::direccion(&cache),
                "bundle": archivos::direccion(&app.path().resource_dir()?),
            });
            let script = PUENTE.replace("__DATOS__", &serde_json::to_string(&almacen.todo())?).replace("__RUTAS__", &rutas.to_string());
            documentos::configurar(app.path().resource_dir()?.join("pdfium"));
            embeddings::configurar(app.path().resource_dir()?);
            sistema::configurar(datos.clone());
            voz::configurar(datos.clone(), app.path().resource_dir()?);
            dictado::configurar(app.handle().clone());
            opencode::configurar(datos.clone());
            procesos::configurar(app.handle().clone());
            app.manage(almacen);
            app.manage(Cache(cache));
            app.manage(Descargas::default());
            app.manage(motor);
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("PyroHorns")
                .inner_size(1200.0, 820.0)
                .min_inner_size(380.0, 600.0)
                .initialization_script(&script)
                .build()?;
            // Arranca el último modelo usado; si se movió o se borró, se elige otro en «Mi PC».
            let motor = app.state::<Motor>();
            if let Some(ultimo) = motor.ultimo_modelo() {
                let _ = motor.iniciar(&ultimo);
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![store_set, models, choose_folder, engine_start, engine_stop, engine_status, download, open_external, fs_call, fs_download, fs_cancel, pick_folder, pick_file, open_path, reveal_path])
        .build(tauri::generate_context!())
        .expect("no se pudo crear la aplicación")
        .run(|app, evento| {
            if let RunEvent::Exit = evento {
                if let Some(motor) = app.try_state::<Motor>() {
                    motor.parar();
                }
                embeddings::parar();
                opencode::parar();
            }
        });
}
