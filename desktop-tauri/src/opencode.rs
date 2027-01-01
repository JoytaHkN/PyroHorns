// OpenCode en el PC (P101, fases 1 y 2): el servidor oficial (binario único, MIT) como proceso propio, solo en 127.0.0.1 y con
// contraseña aleatoria en memoria. Es el equivalente de `PyroHornsOpenCode.kt` (que lo corre dentro de Debian en el teléfono).
// Cada cuenta (la de la app y la de la terminal) tiene su carpeta de datos, así no se mezclan sesiones ni llaves, ni con un
// OpenCode que el usuario ya tenga instalado. Se prueba en Actions; «sin probar en un PC» hasta que se use.

use crate::voz::err;
use aes_gcm::aead::{KeyInit, OsRng};
use aes_gcm::Aes256Gcm;
use base64::Engine;
use serde_json::{json, Value};
use std::fs;
use std::io::{Read, Write};
use std::net::{Ipv4Addr, SocketAddr, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

/// La versión que se instala (la huella y la dirección de descarga están en `src/data/opencode-pc.ts`; una prueba las compara).
pub const VERSION: &str = "v2.7.0";
const USUARIO: &str = "opencode";
const ESPERA_ARRANQUE: Duration = Duration::from_secs(120);

static DATOS: OnceLock<PathBuf> = OnceLock::new();

pub fn configurar(datos: PathBuf) {
    let _ = DATOS.set(datos);
}

fn base() -> PathBuf {
    DATOS.get().cloned().unwrap_or_else(|| std::env::temp_dir().join("pyrohorns"))
}

struct Servidor {
    hijo: Child,
    puerto: u16,
    clave: String,
    cuenta: String,
}

static ESTADO: Mutex<Option<Servidor>> = Mutex::new(None);
/// Solo una orden de arrancar a la vez; el estado se puede mirar mientras tanto.
static ARRANQUE: Mutex<()> = Mutex::new(());
static CONFIG: Mutex<String> = Mutex::new(String::new());

fn cerrojo<T>(m: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

// ---------- Archivos ----------

pub fn nombre_binario() -> &'static str {
    if cfg!(windows) { "opencode.exe" } else { "opencode" }
}

fn carpeta_binario() -> PathBuf {
    base().join("opencode").join("bin").join(VERSION)
}

pub fn binario() -> PathBuf {
    carpeta_binario().join(nombre_binario())
}

/// La carpeta de los proyectos del Taller en el PC: `~/PyroHorns/proyectos` (Linux) o `Documentos\PyroHorns\proyectos` (Windows).
pub fn carpeta_proyectos() -> PathBuf {
    let raiz = if cfg!(windows) { dirs::document_dir().or_else(dirs::home_dir) } else { dirs::home_dir() };
    raiz.unwrap_or_else(std::env::temp_dir).join("PyroHorns").join("proyectos")
}

/// «app» (la cuenta de la app) o «terminal» (la otra); cualquier otra cosa se toma por la de la app.
pub fn cuenta_valida(c: &str) -> &'static str {
    if c == "terminal" { "terminal" } else { "app" }
}

/// Las carpetas de OpenCode de una cuenta: datos (con su sesión y llaves), ajustes, caché y estado.
pub fn carpetas_cuenta(cuenta: &str) -> [PathBuf; 4] {
    let r = base().join("opencode").join("cuentas").join(cuenta_valida(cuenta));
    [r.join("share"), r.join("config"), r.join("cache"), r.join("state")]
}

/// Saca el binario de `opencode` del paquete (.tar.gz en Linux, .zip en Windows) y lo deja listo para ejecutar.
pub fn extraer(paquete: &Path, destino: &Path) -> Result<(), String> {
    fs::create_dir_all(destino).map_err(err)?;
    let nombre = nombre_binario();
    let fuera = destino.join(nombre);
    let parcial = destino.join(format!("{nombre}.parte"));
    let es_zip = paquete.extension().map(|e| e.eq_ignore_ascii_case("zip")).unwrap_or(false);
    let mut encontrado = false;
    if es_zip {
        let mut z = zip::ZipArchive::new(fs::File::open(paquete).map_err(err)?).map_err(err)?;
        for i in 0..z.len() {
            let mut e = z.by_index(i).map_err(err)?;
            if e.is_file() && e.name().rsplit('/').next() == Some(nombre) {
                std::io::copy(&mut e, &mut fs::File::create(&parcial).map_err(err)?).map_err(err)?;
                encontrado = true;
                break;
            }
        }
    } else {
        let mut t = tar::Archive::new(flate2::read::GzDecoder::new(std::io::BufReader::new(fs::File::open(paquete).map_err(err)?)));
        for e in t.entries().map_err(err)? {
            let mut e = e.map_err(err)?;
            let es_el = e.header().entry_type().is_file() && e.path().map_err(err)?.file_name().map(|n| n == nombre).unwrap_or(false);
            if es_el {
                e.unpack(&parcial).map_err(err)?;
                encontrado = true;
                break;
            }
        }
    }
    if !encontrado {
        let _ = fs::remove_file(&parcial);
        return Err("El paquete de OpenCode no trae el programa.".into());
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&parcial, fs::Permissions::from_mode(0o755)).map_err(err)?;
    }
    let _ = fs::remove_file(&fuera);
    fs::rename(&parcial, &fuera).map_err(err)
}

// ---------- Servidor ----------

fn puerto_libre() -> Result<u16, String> {
    TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).and_then(|l| l.local_addr()).map(|a| a.port()).map_err(err)
}

fn clave_aleatoria() -> String {
    Aes256Gcm::generate_key(OsRng).iter().map(|b| format!("{b:02x}")).collect()
}

/// ¿Contesta el servidor con 2xx a su comprobación de salud, con esa contraseña?
pub fn sondear(puerto: u16, clave: &str) -> bool {
    let dir = SocketAddr::from((Ipv4Addr::LOCALHOST, puerto));
    let Ok(mut s) = TcpStream::connect_timeout(&dir, Duration::from_millis(800)) else { return false };
    let _ = s.set_read_timeout(Some(Duration::from_millis(1500)));
    let _ = s.set_write_timeout(Some(Duration::from_millis(1500)));
    let auth = base64::engine::general_purpose::STANDARD.encode(format!("{USUARIO}:{clave}"));
    for ruta in ["global/health", "api/info"] {
        let Ok(mut c) = s.try_clone() else { return false };
        if c.write_all(format!("GET /{ruta} HTTP/1.1\r\nHost: 127.0.0.1\r\nAuthorization: Basic {auth}\r\nAccept: application/json\r\nConnection: close\r\n\r\n").as_bytes()).is_err() {
            return false;
        }
        let mut cabeza = [0u8; 12];
        if c.read_exact(&mut cabeza).is_ok() && cabeza.starts_with(b"HTTP/1.1 2") {
            return true;
        }
        // Otra ruta, otra conexión.
        match TcpStream::connect_timeout(&dir, Duration::from_millis(800)) {
            Ok(n) => s = n,
            Err(_) => return false,
        }
    }
    false
}

/// El entorno del servidor: contraseña, carpetas de la cuenta y config extra. Lo demás (PATH, git, node…) lo hereda.
pub fn entorno(cuenta: &str, clave: &str, config: &str) -> Vec<(String, String)> {
    let [share, cfg, cache, state] = carpetas_cuenta(cuenta);
    let s = |p: &Path| p.to_string_lossy().to_string();
    let mut e = vec![
        ("OPENCODE_SERVER_USERNAME".into(), USUARIO.into()),
        ("OPENCODE_SERVER_PASSWORD".into(), clave.into()),
        ("XDG_DATA_HOME".into(), s(&share)),
        ("XDG_CONFIG_HOME".into(), s(&cfg)),
        ("XDG_CACHE_HOME".into(), s(&cache)),
        ("XDG_STATE_HOME".into(), s(&state)),
        ("OPENCODE_CONFIG_DIR".into(), s(&cfg.join("opencode"))),
        ("OPENCODE_DISABLE_AUTOUPDATE".into(), "true".into()),
    ];
    if !config.trim().is_empty() {
        e.push(("OPENCODE_CONFIG_CONTENT".into(), config.into()));
    }
    e
}

fn info(s: &Servidor) -> Value {
    json!({ "port": s.puerto, "username": USUARIO, "password": s.clave })
}

/// Detiene el servidor (si corre). Se llama al cerrar la app.
pub fn parar() {
    if let Some(mut s) = cerrojo(&ESTADO).take() {
        let _ = s.hijo.kill();
        let _ = s.hijo.wait();
    }
}

/// Cambia la configuración extra; si el servidor corre con otra, se detiene para que arranque con la nueva.
pub fn poner_config(json: &str) {
    let mut c = cerrojo(&CONFIG);
    if *c == json {
        return;
    }
    *c = json.to_string();
    drop(c);
    parar();
}

pub fn estado() -> Value {
    let (puerto, clave) = {
        let mut g = cerrojo(&ESTADO);
        let Some(s) = g.as_mut() else { return json!({ "running": false }) };
        if s.hijo.try_wait().ok().flatten().is_some() {
            return json!({ "running": false });
        }
        (s.puerto, s.clave.clone())
    };
    if sondear(puerto, &clave) {
        json!({ "running": true, "port": puerto, "username": USUARIO, "password": clave })
    } else {
        json!({ "running": false })
    }
}

/// Enciende el servidor con la carpeta de esa cuenta (o devuelve el que ya corre con ella). Tarda hasta 2 minutos la primera vez.
pub fn iniciar(cuenta: &str) -> Result<Value, String> {
    let cuenta = cuenta_valida(cuenta);
    let _uno_a_la_vez = cerrojo(&ARRANQUE);
    {
        let mut g = cerrojo(&ESTADO);
        if let Some(s) = g.as_mut() {
            let vivo = s.hijo.try_wait().ok().flatten().is_none();
            if vivo && s.cuenta == cuenta && sondear(s.puerto, &s.clave) {
                return Ok(info(s));
            }
        }
    }
    parar();
    let exe = binario();
    if !exe.is_file() {
        return Err("Falta OpenCode en este equipo: instálalo en Perfil → Inicio de sesión.".into());
    }
    for c in carpetas_cuenta(cuenta) {
        fs::create_dir_all(&c).map_err(err)?;
    }
    let proyectos = carpeta_proyectos();
    fs::create_dir_all(&proyectos).map_err(err)?;
    let (puerto, clave) = (puerto_libre()?, clave_aleatoria());
    let registro = base().join("opencode").join("servidor.log");
    if fs::metadata(&registro).map(|m| m.len() > 512 * 1024).unwrap_or(false) {
        let _ = fs::remove_file(&registro);
    }
    let log = fs::OpenOptions::new().create(true).append(true).open(&registro).map_err(err)?;
    let mut cmd = Command::new(&exe);
    cmd.args(["serve", "--hostname", "127.0.0.1", "--port", &puerto.to_string()]).current_dir(&proyectos);
    for (k, v) in entorno(cuenta, &clave, &cerrojo(&CONFIG)) {
        cmd.env(k, v);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    let hijo = cmd
        .stdin(Stdio::null())
        .stdout(log.try_clone().map_err(err)?)
        .stderr(log)
        .spawn()
        .map_err(|e| format!("No se pudo arrancar OpenCode: {e}"))?;
    *cerrojo(&ESTADO) = Some(Servidor { hijo, puerto, clave: clave.clone(), cuenta: cuenta.to_string() });
    let limite = Instant::now() + ESPERA_ARRANQUE;
    while Instant::now() < limite {
        let salida = cerrojo(&ESTADO).as_mut().and_then(|s| s.hijo.try_wait().ok().flatten());
        if let Some(codigo) = salida {
            let cola = fs::read_to_string(&registro).unwrap_or_default().lines().rev().take(8).collect::<Vec<_>>().into_iter().rev().collect::<Vec<_>>().join("\n");
            *cerrojo(&ESTADO) = None;
            return Err(format!("OpenCode se cerró al arrancar ({codigo}). {cola}").trim().to_string());
        }
        if sondear(puerto, &clave) {
            return Ok(json!({ "port": puerto, "username": USUARIO, "password": clave }));
        }
        std::thread::sleep(Duration::from_millis(250));
    }
    parar();
    Err("OpenCode tardó demasiado en responder.".into())
}

// ---------- Operaciones ----------

/// Nombre de carpeta seguro: una sola componente, sin separadores, sin «..» ni puntos al inicio.
pub fn nombre_proyecto(n: &str) -> Result<String, String> {
    let n = n.trim();
    let malo = n.is_empty()
        || n.starts_with('.')
        || n.len() > 100
        || n.chars().any(|c| c.is_control() || "/\\:*?\"<>|".contains(c));
    if malo { Err("Nombre de proyecto no válido.".into()) } else { Ok(n.to_string()) }
}

/// Carpetas con `.git` a un nivel dentro de la de proyectos: (nombre, ruta), por nombre.
pub fn listar_proyectos(raiz: &Path) -> Vec<(String, PathBuf)> {
    let mut v: Vec<(String, PathBuf)> = fs::read_dir(raiz)
        .map(|it| it.flatten().filter(|e| e.path().join(".git").exists()).map(|e| (e.file_name().to_string_lossy().to_string(), e.path())).collect())
        .unwrap_or_default();
    v.sort_by(|a, b| a.0.to_lowercase().cmp(&b.0.to_lowercase()));
    v
}

/// Ejecuta `git` sin shell y devuelve el error de forma legible (incluido «git no está instalado»).
fn git(args: &[&str], en: &Path) -> Result<(), String> {
    let mut c = Command::new("git");
    c.args(args).current_dir(en).stdin(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x08000000);
    }
    match c.output() {
        Ok(o) if o.status.success() => Ok(()),
        Ok(o) => Err(String::from_utf8_lossy(&o.stderr).lines().last().unwrap_or("git falló").to_string()),
        Err(_) => Err("Git no está instalado en este computador.".into()),
    }
}

pub fn proyecto_nuevo(nombre: &str) -> Result<PathBuf, String> {
    let dir = carpeta_proyectos().join(nombre_proyecto(nombre)?);
    if dir.exists() { return Err("Ya existe un proyecto con ese nombre.".into()); }
    fs::create_dir_all(&dir).map_err(err)?;
    if let Err(e) = git(&["init"], &dir) { let _ = fs::remove_dir_all(&dir); return Err(e); }
    Ok(dir)
}

pub fn proyecto_clonar(url: &str, nombre: &str) -> Result<PathBuf, String> {
    let url = url.trim();
    if !(url.starts_with("https://") || url.starts_with("http://")) || url.chars().any(|c| c.is_whitespace() || c.is_control()) {
        return Err("La dirección debe ser https://…".into());
    }
    let raiz = carpeta_proyectos();
    fs::create_dir_all(&raiz).map_err(err)?;
    let nombre = nombre_proyecto(nombre)?;
    if raiz.join(&nombre).exists() { return Err("Ya existe un proyecto con ese nombre.".into()); }
    git(&["clone", "--", url, &nombre], &raiz)?;
    Ok(raiz.join(nombre))
}

pub fn despachar(op: &str, a: &Value) -> Result<Value, String> {
    let texto = |k: &str| crate::voz::texto(a, k).map(|t| t.to_string());
    match op {
        "opencode_info" => Ok(json!({
            "version": VERSION,
            "installed": binario().is_file(),
            "os": if cfg!(windows) { "windows" } else if cfg!(target_os = "macos") { "macos" } else { "linux" },
            "arch": std::env::consts::ARCH,
            "projects": crate::archivos::direccion(&carpeta_proyectos()),
            "projectsPath": carpeta_proyectos().to_string_lossy(),
        })),
        "opencode_extract" => {
            let paquete = crate::archivos::ruta(&texto("archive")?);
            extraer(&paquete, &carpeta_binario())?;
            let _ = fs::remove_file(&paquete);
            Ok(Value::Null)
        }
        "opencode_start" => {
            poner_config(a.get("config").and_then(|v| v.as_str()).unwrap_or(""));
            iniciar(a.get("account").and_then(|v| v.as_str()).unwrap_or("app"))
        }
        "opencode_status" => Ok(estado()),
        "opencode_stop" => {
            parar();
            Ok(Value::Null)
        }
        "opencode_config" => {
            poner_config(a.get("config").and_then(|v| v.as_str()).unwrap_or(""));
            Ok(Value::Null)
        }
        "proyectos_listar" => Ok(Value::Array(
            listar_proyectos(&carpeta_proyectos()).into_iter().map(|(n, p)| json!({"name": n, "path": p.to_string_lossy(), "uri": crate::archivos::direccion(&p)})).collect(),
        )),
        "proyecto_nuevo" => {
            let p = proyecto_nuevo(&texto("name")?)?;
            Ok(json!({"path": p.to_string_lossy()}))
        }
        "proyecto_clonar" => {
            let p = proyecto_clonar(&texto("url")?, &texto("name")?)?;
            Ok(json!({"path": p.to_string_lossy()}))
        }
        otro => Err(format!("Operación de OpenCode desconocida: {otro}")),
    }
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn nombres_de_proyecto_no_se_salen_de_la_carpeta() {
        assert!(nombre_proyecto("mi-app").is_ok());
        for malo in ["", "..", ".git", "a/b", "a\\b", "c:x", "x|y"] {
            assert!(nombre_proyecto(malo).is_err(), "{malo}");
        }
    }

    #[test]
    fn lista_solo_carpetas_con_git_y_ordenadas() {
        let r = carpeta("lista");
        for n in ["beta", "Alfa", "sin-git"] { fs::create_dir_all(r.join(n)).unwrap(); }
        for n in ["beta", "Alfa"] { fs::create_dir_all(r.join(n).join(".git")).unwrap(); }
        let v: Vec<String> = listar_proyectos(&r).into_iter().map(|x| x.0).collect();
        assert_eq!(v, vec!["Alfa", "beta"]);
    }

    #[test]
    fn clonar_rechaza_direcciones_raras() {
        assert!(proyecto_clonar("file:///etc", "x").is_err());
        assert!(proyecto_clonar("https://a b", "x").is_err());
    }

    fn carpeta(n: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("pyro-oc-{}-{n}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    /// Un servidor mínimo que contesta a la comprobación de salud con el código dado.
    fn falso(codigo: &'static str) -> u16 {
        let l = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        let p = l.local_addr().unwrap().port();
        std::thread::spawn(move || {
            for c in l.incoming().flatten().take(4) {
                let mut c = c;
                let mut b = [0u8; 512];
                let _ = c.read(&mut b);
                let _ = c.write_all(format!("HTTP/1.1 {codigo}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n").as_bytes());
            }
        });
        p
    }

    #[test]
    fn la_comprobacion_distingue_un_servidor_sano_de_otro_que_rechaza() {
        assert!(sondear(falso("200 OK"), "x"));
        assert!(!sondear(falso("401 Unauthorized"), "x"));
        let libre = puerto_libre().unwrap();
        assert!(!sondear(libre, "x"), "sin nadie escuchando, no está");
    }

    #[test]
    fn las_claves_son_largas_y_distintas() {
        let (a, b) = (clave_aleatoria(), clave_aleatoria());
        assert_eq!(a.len(), 64);
        assert_ne!(a, b);
        assert!(a.chars().all(|c| c.is_ascii_hexdigit()));
    }

    #[test]
    fn el_entorno_aisla_la_cuenta_y_lleva_la_contrasena() {
        let e = entorno("terminal", "secreto", "");
        let v = |k: &str| e.iter().find(|(n, _)| n == k).map(|(_, v)| v.clone());
        assert_eq!(v("OPENCODE_SERVER_PASSWORD").as_deref(), Some("secreto"));
        assert!(v("XDG_DATA_HOME").unwrap().contains("terminal"));
        assert!(entorno("app", "x", "")[2].1.contains("app"));
        assert_ne!(v("XDG_DATA_HOME"), entorno("app", "x", "").iter().find(|(n, _)| n == "XDG_DATA_HOME").map(|(_, v)| v.clone()));
        assert_eq!(v("OPENCODE_DISABLE_AUTOUPDATE").as_deref(), Some("true"));
        assert!(v("OPENCODE_CONFIG_CONTENT").is_none());
        assert_eq!(entorno("app", "x", "{\"a\":1}").iter().find(|(n, _)| n == "OPENCODE_CONFIG_CONTENT").unwrap().1, "{\"a\":1}");
        assert_eq!(cuenta_valida("../x"), "app");
    }

    #[test]
    fn el_binario_se_saca_de_un_tar_gz() {
        let d = carpeta("targz");
        let f = fs::File::create(d.join("p.tar.gz")).unwrap();
        let mut t = tar::Builder::new(flate2::write::GzEncoder::new(f, flate2::Compression::fast()));
        for (n, datos) in [("LICENSE", &b"mit"[..]), (nombre_binario(), &b"programa"[..])] {
            let mut h = tar::Header::new_gnu();
            h.set_size(datos.len() as u64);
            h.set_mode(0o644);
            t.append_data(&mut h, n, datos).unwrap();
        }
        t.into_inner().unwrap().finish().unwrap();
        extraer(&d.join("p.tar.gz"), &d.join("bin")).unwrap();
        assert_eq!(fs::read(d.join("bin").join(nombre_binario())).unwrap(), b"programa");
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(fs::metadata(d.join("bin").join(nombre_binario())).unwrap().permissions().mode() & 0o111, 0o111);
        }
        assert!(!d.join("bin").join(format!("{}.parte", nombre_binario())).exists());
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn el_binario_se_saca_de_un_zip() {
        let d = carpeta("zip");
        let mut z = zip::ZipWriter::new(fs::File::create(d.join("p.zip")).unwrap());
        let o = zip::write::SimpleFileOptions::default();
        z.start_file("LICENSE", o).unwrap();
        z.write_all(b"mit").unwrap();
        z.start_file(nombre_binario(), o).unwrap();
        z.write_all(b"programa").unwrap();
        z.finish().unwrap();
        extraer(&d.join("p.zip"), &d.join("bin")).unwrap();
        assert_eq!(fs::read(d.join("bin").join(nombre_binario())).unwrap(), b"programa");
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn un_paquete_sin_el_programa_da_error() {
        let d = carpeta("vacio");
        let mut z = zip::ZipWriter::new(fs::File::create(d.join("p.zip")).unwrap());
        z.start_file("LICENSE", zip::write::SimpleFileOptions::default()).unwrap();
        z.write_all(b"mit").unwrap();
        z.finish().unwrap();
        assert!(extraer(&d.join("p.zip"), &d.join("bin")).unwrap_err().contains("no trae"));
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn sin_el_programa_no_arranca_y_lo_dice() {
        // Sin carpeta de datos configurada el binario no existe.
        assert!(iniciar("app").unwrap_err().contains("Falta OpenCode"));
        assert_eq!(estado()["running"], json!(false));
    }

    #[test]
    fn los_proyectos_van_en_pyrohorns_proyectos() {
        let p = carpeta_proyectos();
        assert!(p.ends_with(Path::new("PyroHorns").join("proyectos")));
    }
}
