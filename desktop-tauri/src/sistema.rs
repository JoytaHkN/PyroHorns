//! Diagnóstico y sistema del escritorio: lo que en el teléfono dan `readMemoryInfo`, `readCpuInfo`, `readDeviceStatus`, el registro de
//! diagnóstico y «mantener despierto». Las funciones de la interfaz son síncronas y llegan por el protocolo `pyrofs` (`archivos::despachar`).
//! Los formatos (JSON) son los mismos que arma Kotlin, para que la app los lea con los mismos analizadores (`lib/bench.ts`).

use serde_json::{json, Value};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{channel, Sender};
use std::sync::OnceLock;
use sysinfo::{CpuRefreshKind, ProcessesToUpdate, RefreshKind, System};

/// Carpeta de datos de la app (aquí van los registros).
static DATOS: OnceLock<PathBuf> = OnceLock::new();
/// Lo más que ha ocupado este proceso (`hwmKb`).
static PICO: AtomicU64 = AtomicU64::new(0);

pub fn configurar(datos: PathBuf) {
    let _ = DATOS.set(datos);
}

const MAX_REGISTRO: usize = 200 * 1024;

fn carpeta() -> PathBuf {
    DATOS.get().cloned().unwrap_or_else(std::env::temp_dir)
}

fn texto<'a>(a: &'a Value, clave: &str) -> Result<&'a str, String> {
    a.get(clave).and_then(|v| v.as_str()).ok_or_else(|| format!("Falta «{clave}»."))
}

// ---------- Memoria y CPU ----------

fn memoria() -> Value {
    // En sysinfo 0.40 crear el sistema puede fallar (un sistema sin /proc, por ejemplo): entonces no se sabe nada.
    let Ok(mut sys) = System::new() else {
        return json!({ "rssKb": -1, "hwmKb": -1, "availKb": -1, "totalKb": -1 });
    };
    sys.refresh_memory();
    let mut rss = 0u64;
    if let Ok(pid) = sysinfo::get_current_pid() {
        sys.refresh_processes(ProcessesToUpdate::Some(&[pid]), true);
        rss = sys.process(pid).map(|p| p.memory() / 1024).unwrap_or(0);
    }
    let pico = PICO.fetch_max(rss, Ordering::Relaxed).max(rss);
    json!({ "rssKb": rss, "hwmKb": pico, "availKb": sys.available_memory() / 1024, "totalKb": sys.total_memory() / 1024 })
}

/// Las extensiones de la CPU (línea `flags` o `Features` de /proc/cpuinfo; vacío donde no existe).
pub fn extensiones(cpuinfo: &str) -> String {
    cpuinfo
        .lines()
        .find(|l| l.starts_with("flags") || l.starts_with("Features"))
        .and_then(|l| l.split_once(':'))
        .map(|(_, v)| v.trim().to_string())
        .unwrap_or_default()
}

fn cpu() -> Value {
    let Ok(sys) = System::new_with_specifics(RefreshKind::nothing().with_cpu(CpuRefreshKind::everything())) else {
        return json!({ "features": "", "maxKhz": [], "brand": "" });
    };
    let cpus = sys.cpus();
    let mut khz: Vec<u64> = Vec::new();
    for (i, c) in cpus.iter().enumerate() {
        let tope = fs::read_to_string(format!("/sys/devices/system/cpu/cpu{i}/cpufreq/cpuinfo_max_freq")).ok().and_then(|t| t.trim().parse::<u64>().ok());
        khz.push(tope.unwrap_or(c.frequency() * 1000));
    }
    let features = fs::read_to_string("/proc/cpuinfo").map(|t| extensiones(&t)).unwrap_or_default();
    json!({ "features": features, "maxKhz": khz, "brand": cpus.first().map(|c| c.brand().to_string()).unwrap_or_default() })
}

// ---------- Batería y temperatura ----------

pub struct Bateria {
    pub porcentaje: i64,
    pub temperatura: f64,
    pub cargando: bool,
}

/// De lo que dice el kernel (`capacity`, `status`, `temp` en décimas de grado) a los valores de la app; -1 donde no se sabe.
pub fn bateria_desde(capacidad: Option<&str>, estado: Option<&str>, temp_decimas: Option<&str>, corriente_conectada: bool) -> Bateria {
    let porcentaje = capacidad.and_then(|t| t.trim().parse::<i64>().ok()).unwrap_or(-1);
    let temperatura = temp_decimas.and_then(|t| t.trim().parse::<f64>().ok()).map(|d| d / 10.0).unwrap_or(-1.0);
    let cargando = matches!(estado.map(str::trim), Some("Charging")) || (corriente_conectada && porcentaje >= 0);
    Bateria { porcentaje, temperatura, cargando }
}

fn leer(p: &Path) -> Option<String> {
    fs::read_to_string(p).ok()
}

fn estado_del_equipo() -> Value {
    let base = Path::new("/sys/class/power_supply");
    let mut bateria = None;
    let mut conectada = false;
    if let Ok(it) = fs::read_dir(base) {
        for e in it.flatten() {
            let dir = e.path();
            match leer(&dir.join("type")).as_deref().map(str::trim) {
                Some("Battery") if bateria.is_none() => bateria = Some(dir),
                Some("Mains") | Some("USB") => conectada |= leer(&dir.join("online")).map(|t| t.trim() == "1").unwrap_or(false),
                _ => {}
            }
        }
    }
    let b = match &bateria {
        Some(d) => bateria_desde(leer(&d.join("capacity")).as_deref(), leer(&d.join("status")).as_deref(), leer(&d.join("temp")).as_deref(), conectada),
        None => Bateria { porcentaje: -1, temperatura: -1.0, cargando: conectada },
    };
    // Temperaturas de los sensores del equipo (CPU, placa…), en °C.
    let mut sensores = Vec::new();
    if let Ok(it) = fs::read_dir("/sys/class/thermal") {
        for e in it.flatten() {
            let dir = e.path();
            if !e.file_name().to_string_lossy().starts_with("thermal_zone") {
                continue;
            }
            let tipo = leer(&dir.join("type")).unwrap_or_default();
            if let Some(m) = leer(&dir.join("temp")).and_then(|t| t.trim().parse::<f64>().ok()) {
                sensores.push(format!("{} {:.0} °C", tipo.trim(), m / 1000.0));
            }
        }
    }
    json!({ "batteryPct": b.porcentaje, "batteryTempC": b.temperatura, "charging": b.cargando, "thermal": -1, "powerSave": false, "sensors": sensores.join(" ") })
}

fn modelo() -> String {
    let host = System::host_name().unwrap_or_else(|_| "Computador".into());
    let so = System::long_os_version().unwrap_or_default();
    if so.is_empty() { host } else { format!("{host} · {so}") }
}

// ---------- Registro de diagnóstico ----------

fn archivo(nombre: &str) -> PathBuf {
    carpeta().join(nombre)
}

/// Añade una línea y, si el archivo pasa del tope, deja solo su final.
pub fn anexar(p: &Path, linea: &str) -> Result<(), String> {
    if let Some(dir) = p.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let mut f = fs::OpenOptions::new().create(true).append(true).open(p).map_err(|e| e.to_string())?;
    writeln!(f, "{}", linea.trim_end_matches('\n')).map_err(|e| e.to_string())?;
    drop(f);
    if fs::metadata(p).map(|m| m.len() as usize).unwrap_or(0) > MAX_REGISTRO {
        let t = fs::read_to_string(p).unwrap_or_default();
        let mut desde = t.len().saturating_sub(MAX_REGISTRO / 2);
        while !t.is_char_boundary(desde) {
            desde += 1;
        }
        let resto = t[desde..].split_once('\n').map(|(_, r)| r).unwrap_or("");
        fs::write(p, resto).map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn leer_registro(nombre: &str) -> Value {
    match fs::read_to_string(archivo(nombre)) {
        Ok(t) if !t.trim().is_empty() => json!(t),
        _ => Value::Null,
    }
}

fn informe(lineas: usize) -> String {
    let m = memoria();
    let c = cpu();
    let mut out = vec![
        format!("PyroHorns (escritorio) {}", env!("CARGO_PKG_VERSION")),
        format!("Equipo: {}", modelo()),
        format!("Sistema: {} {}", std::env::consts::OS, std::env::consts::ARCH),
        format!("Memoria: {} MB en total, {} MB libres; la app usa {} MB", m["totalKb"].as_u64().unwrap_or(0) / 1024, m["availKb"].as_u64().unwrap_or(0) / 1024, m["rssKb"].as_u64().unwrap_or(0) / 1024),
        format!("CPU: {} · {} núcleos", c["brand"].as_str().unwrap_or("desconocida"), c["maxKhz"].as_array().map(|a| a.len()).unwrap_or(0)),
        String::new(),
        "== Registro de la app ==".to_string(),
    ];
    let registro = fs::read_to_string(archivo("diagnostico.log")).unwrap_or_default();
    let todas: Vec<&str> = registro.lines().collect();
    out.extend(todas[todas.len().saturating_sub(lineas)..].iter().map(|l| l.to_string()));
    out.join("\n")
}

// ---------- Mantener despierto ----------

enum Orden {
    Trabajo(bool),
    Pantalla(bool),
}

/// Un hilo propio guarda los «no dormir» (así no dependen de qué hilo los pida ni de si el crate los deja cruzar hilos).
fn vigilante() -> &'static Sender<Orden> {
    static TX: OnceLock<Sender<Orden>> = OnceLock::new();
    TX.get_or_init(|| {
        let (tx, rx) = channel::<Orden>();
        std::thread::spawn(move || {
            let mut trabajo = None;
            let mut pantalla = None;
            let crear = |display: bool| {
                let mut b = keepawake::Builder::default();
                b.idle(true).display(display).reason("PyroHorns está trabajando").app_name("PyroHorns");
                b.create().ok()
            };
            for orden in rx {
                match orden {
                    Orden::Trabajo(true) => trabajo = trabajo.or_else(|| crear(false)),
                    Orden::Trabajo(false) => trabajo = None,
                    Orden::Pantalla(true) => pantalla = pantalla.or_else(|| crear(true)),
                    Orden::Pantalla(false) => pantalla = None,
                }
            }
        });
        tx
    })
}

static TRABAJANDO: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

pub fn despachar(op: &str, a: &Value) -> Result<Value, String> {
    match op {
        "mem_info" => Ok(json!(memoria().to_string())),
        "reset_peak" => {
            PICO.store(0, Ordering::Relaxed);
            Ok(json!(true))
        }
        "cpu_info" => Ok(json!(cpu().to_string())),
        "device_status" => Ok(json!(estado_del_equipo().to_string())),
        "device_model" => Ok(json!(modelo())),
        "is_charging" => Ok(json!(estado_del_equipo()["charging"].as_bool().unwrap_or(false))),
        "diag_append" => anexar(&archivo("diagnostico.log"), texto(a, "line")?).map(|_| Value::Null),
        "diag_text_append" => anexar(&archivo("diagnostico-textos.log"), texto(a, "line")?).map(|_| Value::Null),
        "diag_read" => Ok(leer_registro("diagnostico.log")),
        "diag_clear" => {
            let _ = fs::remove_file(archivo("diagnostico.log"));
            Ok(Value::Null)
        }
        "diag_texts_clear" => {
            let _ = fs::remove_file(archivo("diagnostico-textos.log"));
            Ok(Value::Null)
        }
        "diag_full" => Ok(json!(informe(a.get("lines").and_then(|v| v.as_u64()).unwrap_or(200) as usize))),
        "work_start" => {
            TRABAJANDO.store(true, Ordering::Relaxed);
            if a.get("awake").and_then(|v| v.as_bool()).unwrap_or(true) {
                let _ = vigilante().send(Orden::Trabajo(true));
            }
            Ok(Value::Null)
        }
        "work_stop" => {
            TRABAJANDO.store(false, Ordering::Relaxed);
            let _ = vigilante().send(Orden::Trabajo(false));
            Ok(Value::Null)
        }
        "work_is" => Ok(json!(TRABAJANDO.load(Ordering::Relaxed))),
        "screen_on" => {
            let _ = vigilante().send(Orden::Pantalla(a.get("on").and_then(|v| v.as_bool()).unwrap_or(false)));
            Ok(Value::Null)
        }
        otro => Err(format!("Operación de sistema desconocida: {otro}")),
    }
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn la_bateria_se_lee_del_kernel() {
        let b = bateria_desde(Some("80\n"), Some("Charging\n"), Some("305\n"), false);
        assert_eq!((b.porcentaje, b.cargando), (80, true));
        assert!((b.temperatura - 30.5).abs() < 0.001);
        let sin = bateria_desde(None, None, None, false);
        assert_eq!((sin.porcentaje, sin.cargando), (-1, false));
        assert!(bateria_desde(Some("100"), Some("Full"), None, true).cargando);
    }

    #[test]
    fn las_extensiones_de_la_cpu() {
        assert_eq!(extensiones("processor : 0\nflags\t\t: fpu avx2 sse4_2\nmodel : x"), "fpu avx2 sse4_2");
        assert_eq!(extensiones("Features : fp asimd asimddp"), "fp asimd asimddp");
        assert_eq!(extensiones(""), "");
    }

    #[test]
    fn la_memoria_trae_los_cuatro_datos() {
        let m = memoria();
        for k in ["rssKb", "hwmKb", "availKb", "totalKb"] {
            assert!(m[k].is_number(), "falta {k}");
        }
        // Donde el sistema da datos, el total existe y el pico no baja de lo que ocupa ahora.
        if m["totalKb"].as_i64().unwrap() >= 0 {
            assert!(m["totalKb"].as_i64().unwrap() > 0);
            assert!(m["hwmKb"].as_i64().unwrap() >= m["rssKb"].as_i64().unwrap());
        }
    }

    #[test]
    fn el_registro_se_recorta_sin_romper_letras() {
        let d = std::env::temp_dir().join(format!("pyrohorns-diag-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        let p = d.join("a.log");
        for i in 0..6000 {
            anexar(&p, &format!("línea {i} con ñandú y acentos áéíóú")).unwrap();
        }
        let t = fs::read_to_string(&p).unwrap();
        assert!(t.len() <= MAX_REGISTRO + 200);
        assert!(t.contains("línea 5999"));
        assert!(!t.contains("línea 0 "));
        let _ = fs::remove_dir_all(d);
    }
}
