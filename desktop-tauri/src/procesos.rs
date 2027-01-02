//! Procesos y terminales del escritorio (P107/P108, fase 1): lo que en el teléfono hace el Debian de la app (`linuxRun`, `agentStart`,
//! la terminal) aquí lo hace el propio sistema. Sin shell intermedio salvo el intérprete del usuario para los guiones; en Linux y macOS.
//! Windows queda fuera a propósito (el escritorio de Windows es un servidor de modelos; ver `docs/planes/escritorio-paridad.md`).

use crate::voz::{err, numero, texto};
use base64::Engine;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::path::Path;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

static APP: OnceLock<AppHandle> = OnceLock::new();

pub fn configurar(app: AppHandle) {
    let _ = APP.set(app);
}

/// Quien recibe los eventos (`pyro-agent`, `pyro-pty`); en las pruebas se cambia por un canal.
type Emisor = Arc<dyn Fn(&str, Value) + Send + Sync>;

fn emisor_de_la_app() -> Emisor {
    Arc::new(|evento, carga| {
        if let Some(app) = APP.get() {
            let _ = app.emit(evento, carga);
        }
    })
}

/// El intérprete para guiones: `bash` si existe, si no `sh`. Windows no.
fn interprete() -> Result<&'static str, String> {
    if cfg!(windows) {
        return Err("Los procesos del escritorio solo están en Linux y macOS por ahora.".into());
    }
    Ok(if Path::new("/bin/bash").exists() || Path::new("/usr/bin/bash").exists() { "bash" } else { "sh" })
}

/// Donde la app instala los agentes del equipo (Claude Code, Codex): `~/.pyrohorns/agentes/bin`. Va primero en el `PATH` de todo lo que se lanza.
pub fn carpeta_agentes() -> std::path::PathBuf {
    dirs::home_dir().unwrap_or_else(std::env::temp_dir).join(".pyrohorns").join("agentes").join("bin")
}

fn path_con_agentes() -> String {
    let dir = carpeta_agentes();
    match std::env::var_os("PATH") {
        Some(p) => std::env::join_paths(std::iter::once(dir).chain(std::env::split_paths(&p))).map(|j| j.to_string_lossy().to_string()).unwrap_or_default(),
        None => dir.to_string_lossy().to_string(),
    }
}

fn orden(script: &str, cwd: Option<&str>) -> Result<Command, String> {
    let mut c = Command::new(interprete()?);
    c.env("PATH", path_con_agentes());
    // Salida y errores juntos, como en la terminal.
    c.arg("-c").arg(format!("exec 2>&1\n{script}"));
    if let Some(d) = cwd.filter(|d| !d.is_empty()) {
        c.current_dir(d);
    }
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        c.process_group(0);
    }
    Ok(c)
}

/// Mata el proceso y lo que haya lanzado (todo su grupo en Unix).
fn matar(hijo: &mut Child) {
    #[cfg(unix)]
    {
        let _ = Command::new("kill").args(["-KILL", &format!("-{}", hijo.id())]).stderr(Stdio::null()).status();
    }
    let _ = hijo.kill();
    let _ = hijo.wait();
}

// ---------- Órdenes con límite de tiempo (`linuxRun`) ----------

pub fn ejecutar(script: &str, segundos: u64, cwd: Option<&str>) -> Result<String, String> {
    let mut hijo = orden(script, cwd)?.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().map_err(err)?;
    let mut salida = hijo.stdout.take().ok_or("Sin salida.")?;
    let lector = std::thread::spawn(move || {
        let mut v = Vec::new();
        let _ = salida.read_to_end(&mut v);
        String::from_utf8_lossy(&v).to_string()
    });
    let inicio = Instant::now();
    let limite = Duration::from_secs(segundos.max(1));
    let estado = loop {
        if let Some(s) = hijo.try_wait().map_err(err)? {
            break s;
        }
        if inicio.elapsed() > limite {
            matar(&mut hijo);
            let _ = lector.join();
            return Err(format!("Tardó más de {} s y se detuvo.", limite.as_secs()));
        }
        std::thread::sleep(Duration::from_millis(20));
    };
    let texto = lector.join().unwrap_or_default();
    if estado.success() {
        Ok(texto)
    } else {
        Err(format!("Código {}.\n{}", estado.code().unwrap_or(-1), texto.lines().rev().take(8).collect::<Vec<_>>().into_iter().rev().collect::<Vec<_>>().join("\n")))
    }
}

// ---------- Procesos vivos (agentes) ----------

struct Vivo {
    hijo: Arc<Mutex<Child>>,
    entrada: Option<ChildStdin>,
}

fn vivos() -> &'static Mutex<HashMap<String, Vivo>> {
    static V: OnceLock<Mutex<HashMap<String, Vivo>>> = OnceLock::new();
    V.get_or_init(|| Mutex::new(HashMap::new()))
}

/// Arranca `script`; cada línea de su salida sale como `{ id, line }` y al terminar `{ id, exit }`.
fn lanzar(id: &str, script: &str, cwd: Option<&str>, emitir: Emisor) -> Result<(), String> {
    if vivos().lock().map_err(err)?.contains_key(id) {
        return Err(format!("«{id}» ya está en marcha."));
    }
    let mut hijo = orden(script, cwd)?.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().map_err(|e| format!("No se pudo arrancar: {e}"))?;
    let entrada = hijo.stdin.take();
    let salida = hijo.stdout.take().ok_or("Sin salida.")?;
    let hijo = Arc::new(Mutex::new(hijo));
    vivos().lock().map_err(err)?.insert(id.to_string(), Vivo { hijo: hijo.clone(), entrada });
    let (id_l, em_l) = (id.to_string(), emitir.clone());
    let lector = std::thread::spawn(move || {
        for linea in BufReader::new(salida).split(b'\n').map_while(Result::ok) {
            em_l("pyro-agent", json!({ "id": id_l, "line": String::from_utf8_lossy(&linea).trim_end_matches('\r') }));
        }
    });
    let id_e = id.to_string();
    std::thread::spawn(move || {
        let codigo = loop {
            let fin = hijo.lock().ok().and_then(|mut h| h.try_wait().ok().flatten());
            if let Some(s) = fin {
                break s.code().unwrap_or(-1);
            }
            std::thread::sleep(Duration::from_millis(30));
        };
        let _ = lector.join();
        if let Ok(mut v) = vivos().lock() {
            v.remove(&id_e);
        }
        emitir("pyro-agent", json!({ "id": id_e, "exit": codigo }));
    });
    Ok(())
}

fn enviar(id: &str, texto: &str) -> bool {
    let Ok(mut v) = vivos().lock() else { return false };
    let Some(p) = v.get_mut(id) else { return false };
    p.entrada.as_mut().map(|e| e.write_all(texto.as_bytes()).and_then(|_| e.flush()).is_ok()).unwrap_or(false)
}

fn detener(id: &str) {
    let hijo = vivos().lock().ok().and_then(|v| v.get(id).map(|p| p.hijo.clone()));
    if let Some(h) = hijo {
        if let Ok(mut h) = h.lock() {
            #[cfg(unix)]
            {
                let _ = Command::new("kill").args(["-KILL", &format!("-{}", h.id())]).stderr(Stdio::null()).status();
            }
            let _ = h.kill();
        }
    }
}

// ---------- Terminales (PTY) ----------

struct Terminal {
    maestro: Box<dyn portable_pty::MasterPty + Send>,
    escritor: Box<dyn Write + Send>,
    hijo: Box<dyn portable_pty::Child + Send + Sync>,
}

fn terminales() -> &'static Mutex<HashMap<String, Terminal>> {
    static T: OnceLock<Mutex<HashMap<String, Terminal>>> = OnceLock::new();
    T.get_or_init(|| Mutex::new(HashMap::new()))
}

fn abrir_terminal(id: &str, cwd: Option<&str>, script: Option<&str>, columnas: u16, filas: u16, emitir: Emisor) -> Result<(), String> {
    use portable_pty::{native_pty_system, CommandBuilder, PtySize};
    let shell = interprete()?;
    if terminales().lock().map_err(err)?.contains_key(id) {
        return Err(format!("La terminal «{id}» ya está abierta."));
    }
    let par = native_pty_system().openpty(PtySize { rows: filas.max(2), cols: columnas.max(2), pixel_width: 0, pixel_height: 0 }).map_err(err)?;
    let mut cmd = CommandBuilder::new(shell);
    match script {
        Some(s) => {
            cmd.arg("-c");
            cmd.arg(s);
        }
        None => cmd.arg("-l"),
    }
    cmd.env("TERM", "xterm-256color");
    if let Some(d) = cwd.filter(|d| !d.is_empty()) {
        cmd.cwd(d);
    }
    let hijo = par.slave.spawn_command(cmd).map_err(err)?;
    drop(par.slave);
    let mut lector = par.master.try_clone_reader().map_err(err)?;
    let escritor = par.master.take_writer().map_err(err)?;
    terminales().lock().map_err(err)?.insert(id.to_string(), Terminal { maestro: par.master, escritor, hijo });
    let id_l = id.to_string();
    std::thread::spawn(move || {
        let mut buf = [0u8; 8192];
        loop {
            match lector.read(&mut buf) {
                Ok(0) | Err(_) => break,
                Ok(n) => emitir("pyro-pty", json!({ "id": id_l, "data": base64::engine::general_purpose::STANDARD.encode(&buf[..n]) })),
            }
        }
        let codigo = terminales().lock().ok().and_then(|mut t| t.remove(&id_l)).and_then(|mut t| t.hijo.wait().ok()).map(|s| s.exit_code() as i64).unwrap_or(-1);
        emitir("pyro-pty", json!({ "id": id_l, "exit": codigo }));
    });
    Ok(())
}

// ---------- Operaciones del puente ----------

pub fn despachar(op: &str, a: &Value) -> Result<Value, String> {
    let id = || texto(a, "id").map(|t| t.to_string());
    let cwd = a.get("cwd").and_then(|v| v.as_str());
    match op {
        "agentes_info" => {
            let bin = carpeta_agentes();
            Ok(json!({
                "bin": bin.to_string_lossy(),
                "claude": bin.join("claude").is_file(),
                "codex": bin.join("codex").is_file() && bin.join("codex-code-mode-host").is_file(),
                "versions": { "claude": std::fs::read_to_string(bin.join(".claude-version")).unwrap_or_default().trim(), "codex": std::fs::read_to_string(bin.join(".codex-version")).unwrap_or_default().trim() },
            }))
        }
        "proc_run" => Ok(Value::String(ejecutar(texto(a, "script")?, numero(a, "seconds", 60.0) as u64, cwd)?)),
        "agent_start" => lanzar(&id()?, texto(a, "script")?, cwd, emisor_de_la_app()).map(|_| Value::Null),
        "agent_send" => Ok(Value::Bool(enviar(&id()?, &format!("{}\n", texto(a, "text")?)))),
        "agent_send_raw" => Ok(Value::Bool(enviar(&id()?, texto(a, "text")?))),
        "agent_running" => Ok(Value::Bool(vivos().lock().map(|v| v.contains_key(&id().unwrap_or_default())).unwrap_or(false))),
        "agent_stop" => {
            detener(&id()?);
            Ok(Value::Null)
        }
        "pty_open" => abrir_terminal(&id()?, cwd, a.get("script").and_then(|v| v.as_str()), numero(a, "cols", 80.0) as u16, numero(a, "rows", 24.0) as u16, emisor_de_la_app()).map(|_| Value::Null),
        "pty_write" => {
            let mut t = terminales().lock().map_err(err)?;
            let term = t.get_mut(&id()?).ok_or("Esa terminal no está abierta.")?;
            term.escritor.write_all(texto(a, "data")?.as_bytes()).and_then(|_| term.escritor.flush()).map_err(err)?;
            Ok(Value::Null)
        }
        "pty_resize" => {
            let t = terminales().lock().map_err(err)?;
            if let Some(term) = t.get(&id()?) {
                term.maestro.resize(portable_pty::PtySize { rows: numero(a, "rows", 24.0) as u16, cols: numero(a, "cols", 80.0) as u16, pixel_width: 0, pixel_height: 0 }).map_err(err)?;
            }
            Ok(Value::Null)
        }
        "pty_close" => {
            if let Some(mut term) = terminales().lock().map_err(err)?.remove(&id()?) {
                let _ = term.hijo.kill();
            }
            Ok(Value::Null)
        }
        otro => Err(format!("Operación de procesos desconocida: {otro}")),
    }
}

#[cfg(all(test, unix))]
mod pruebas {
    use super::*;
    use std::sync::mpsc;

    fn canal() -> (Emisor, mpsc::Receiver<(String, Value)>) {
        let (tx, rx) = mpsc::channel();
        let tx = Mutex::new(tx);
        (Arc::new(move |e: &str, v: Value| drop(tx.lock().unwrap().send((e.to_string(), v)))), rx)
    }

    fn hasta_salida(rx: &mpsc::Receiver<(String, Value)>, clave: &str) -> (Vec<String>, i64) {
        let mut lineas = vec![];
        loop {
            let (_, v) = rx.recv_timeout(Duration::from_secs(10)).expect("el evento llega");
            if let Some(l) = v.get("line").and_then(|x| x.as_str()) {
                lineas.push(l.to_string());
            }
            if let Some(c) = v.get(clave).and_then(|x| x.as_i64()) {
                return (lineas, c);
            }
        }
    }

    #[test]
    fn una_orden_devuelve_su_salida_con_los_errores_juntos() {
        assert_eq!(ejecutar("echo hola; echo mal >&2", 5, None).unwrap(), "hola\nmal\n");
    }

    #[test]
    fn los_agentes_instalados_van_primero_en_el_path() {
        let salida = ejecutar("echo $PATH", 5, None).unwrap();
        assert!(salida.trim().starts_with(carpeta_agentes().to_string_lossy().as_ref()), "{salida}");
        assert_eq!(despachar("agentes_info", &json!({})).unwrap()["claude"], Value::Bool(carpeta_agentes().join("claude").is_file()));
    }

    #[test]
    fn una_orden_que_falla_dice_el_codigo_y_lo_ultimo() {
        let e = ejecutar("echo detalle; exit 3", 5, None).unwrap_err();
        assert!(e.starts_with("Código 3.") && e.contains("detalle"), "{e}");
    }

    #[test]
    fn una_orden_lenta_se_corta_a_tiempo() {
        let t = Instant::now();
        assert!(ejecutar("sleep 30", 1, None).unwrap_err().contains("Tardó más de 1 s"));
        assert!(t.elapsed() < Duration::from_secs(10));
    }

    #[test]
    fn un_proceso_vivo_emite_lineas_recibe_entrada_y_termina() {
        let (em, rx) = canal();
        lanzar("prueba-eco", "while read l; do echo \"eco:$l\"; [ \"$l\" = fin ] && exit 7; done", None, em).unwrap();
        assert!(vivos().lock().unwrap().contains_key("prueba-eco"));
        assert!(enviar("prueba-eco", "uno\n"));
        assert!(enviar("prueba-eco", "fin\n"));
        let (lineas, codigo) = hasta_salida(&rx, "exit");
        assert_eq!(lineas, vec!["eco:uno", "eco:fin"]);
        assert_eq!(codigo, 7);
        assert!(!vivos().lock().unwrap().contains_key("prueba-eco"));
    }

    #[test]
    fn detener_mata_tambien_a_los_hijos() {
        let (em, rx) = canal();
        lanzar("prueba-larga", "sleep 60 & sleep 60", None, em).unwrap();
        assert!(lanzar("prueba-larga", "true", None, canal().0).is_err(), "no se arranca dos veces");
        detener("prueba-larga");
        let (_, codigo) = hasta_salida(&rx, "exit");
        assert_ne!(codigo, 0);
    }

    #[test]
    fn la_terminal_corre_un_guion_y_devuelve_su_texto() {
        let (em, rx) = canal();
        abrir_terminal("prueba-pty", None, Some("echo hola-pty; exit 4"), 80, 24, em).unwrap();
        let mut texto = String::new();
        let codigo = loop {
            let (_, v) = rx.recv_timeout(Duration::from_secs(10)).expect("evento");
            if let Some(d) = v.get("data").and_then(|x| x.as_str()) {
                texto.push_str(&String::from_utf8_lossy(&base64::engine::general_purpose::STANDARD.decode(d).unwrap()));
            }
            if let Some(c) = v.get("exit").and_then(|x| x.as_i64()) {
                break c;
            }
        };
        assert!(texto.contains("hola-pty"), "{texto}");
        assert_eq!(codigo, 4);
    }

    #[test]
    fn operaciones_desconocidas_y_sin_datos_fallan_claro() {
        assert!(despachar("proc_nada", &json!({})).is_err());
        assert!(despachar("proc_run", &json!({})).unwrap_err().contains("Falta"));
        assert_eq!(despachar("agent_running", &json!({ "id": "no-existe" })).unwrap(), Value::Bool(false));
    }
}
