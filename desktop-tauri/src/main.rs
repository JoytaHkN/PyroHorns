// PyroHorns en el computador (Tauri): la misma interfaz (export web de Expo) con el motor llama.cpp al lado.
// Sustituye poco a poco a desktop/ (Electron); ver docs/planes/escritorio-rust-auditoria.md.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod almacen;
mod motor;

use almacen::Almacen;
use motor::{Estado, Modelos, Motor};
use tauri::{AppHandle, Manager, RunEvent, State, WebviewUrl, WebviewWindowBuilder};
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
            let script = PUENTE.replace("__DATOS__", &serde_json::to_string(&almacen.todo())?);
            app.manage(almacen);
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
        .invoke_handler(tauri::generate_handler![store_set, models, choose_folder, engine_start, engine_stop, engine_status, download, open_external])
        .build(tauri::generate_context!())
        .expect("no se pudo crear la aplicación")
        .run(|app, evento| {
            if let RunEvent::Exit = evento {
                if let Some(motor) = app.try_state::<Motor>() {
                    motor.parar();
                }
            }
        });
}
