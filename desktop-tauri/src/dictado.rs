// Dictado en el escritorio (P087, fase 4b): graba con el micrófono (cpal), corta al detectar silencio y transcribe con Canary
// usando `sherpa-onnx-offline` como proceso. Es el equivalente de `listenOnce` del teléfono (PyroHornsAsr.kt).
// El audio nunca sale del equipo. Sin un PC a mano: se prueba en Actions (lo puro) y queda «sin probar con micrófono real».

use crate::voz::{correr, err, motor, numero, temporal, texto};
use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::SampleFormat;
use serde_json::{json, Value};
use std::fs;
use std::path::Path;
use std::sync::atomic::{AtomicU8, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

static APP: OnceLock<AppHandle> = OnceLock::new();
/// 0 = seguir escuchando; 1 = terminar y transcribir lo grabado; 2 = terminar y tirarlo.
static ORDEN: AtomicU8 = AtomicU8::new(0);
static ESCUCHANDO: Mutex<bool> = Mutex::new(false);

const TASA: u32 = 16_000;
/// Sin que nadie hable, se da por terminada la escucha (igual que en el teléfono: no se queda abierta).
const ESPERA_SIN_VOZ_S: f64 = 10.0;

pub fn configurar(app: AppHandle) {
    let _ = APP.set(app);
}

// ---------- Audio ----------

/// Pasa el audio del micrófono (cualquier canales y tasa) a mono de 16 kHz, por interpolación lineal y sin perder el hilo entre bloques.
pub struct Remuestreo {
    paso: f64,
    fase: f64,
    previo: f32,
}

impl Remuestreo {
    pub fn nuevo(tasa: u32) -> Self {
        Remuestreo { paso: tasa as f64 / TASA as f64, fase: 0.0, previo: 0.0 }
    }

    pub fn procesar(&mut self, entrada: &[f32], canales: usize) -> Vec<f32> {
        let canales = canales.max(1);
        let mut salida = Vec::with_capacity(entrada.len() / canales / 2 + 1);
        for marco in entrada.chunks_exact(canales) {
            let x = marco.iter().sum::<f32>() / canales as f32;
            while self.fase < 1.0 {
                salida.push(self.previo + (x - self.previo) * self.fase as f32);
                self.fase += self.paso;
            }
            self.fase -= 1.0;
            self.previo = x;
        }
        salida
    }
}

/// Volumen (valor cuadrático medio) de un trozo de audio.
pub fn rms(m: &[f32]) -> f32 {
    if m.is_empty() {
        return 0.0;
    }
    (m.iter().map(|x| x * x).sum::<f32>() / m.len() as f32).sqrt()
}

/// ¿Hay voz? Por encima de tres veces el ruido de fondo (que se va aprendiendo en los silencios) y de un mínimo.
pub fn es_voz(volumen: f32, ruido: f32) -> bool {
    volumen > (ruido * 3.0).max(0.012)
}

/// Un WAV PCM de 16 bits, mono, a 16 kHz.
pub fn escribir_wav(destino: &Path, muestras: &[f32]) -> Result<(), String> {
    let datos = (muestras.len() * 2) as u32;
    let mut b = Vec::with_capacity(44 + datos as usize);
    b.extend_from_slice(b"RIFF");
    b.extend_from_slice(&(36 + datos).to_le_bytes());
    b.extend_from_slice(b"WAVEfmt ");
    b.extend_from_slice(&16u32.to_le_bytes());
    b.extend_from_slice(&[1, 0, 1, 0]);
    b.extend_from_slice(&TASA.to_le_bytes());
    b.extend_from_slice(&(TASA * 2).to_le_bytes());
    b.extend_from_slice(&[2, 0, 16, 0]);
    b.extend_from_slice(b"data");
    b.extend_from_slice(&datos.to_le_bytes());
    for m in muestras {
        b.extend_from_slice(&((m.clamp(-1.0, 1.0) * 32767.0) as i16).to_le_bytes());
    }
    fs::write(destino, b).map_err(err)
}

// ---------- Transcribir ----------

/// Los argumentos de `sherpa-onnx-offline` para un modelo Canary en la carpeta `modelo` (el mismo paquete que usa el teléfono).
pub fn argumentos_canary(modelo: &Path, hilos: u64, idioma: &str, wav: &Path) -> Vec<String> {
    vec![
        format!("--canary-encoder={}", modelo.join("encoder.int8.onnx").display()),
        format!("--canary-decoder={}", modelo.join("decoder.int8.onnx").display()),
        format!("--tokens={}", modelo.join("tokens.txt").display()),
        format!("--canary-src-lang={idioma}"),
        format!("--canary-tgt-lang={idioma}"),
        "--canary-use-pnc=1".into(),
        format!("--num-threads={}", hilos.clamp(1, 16)),
        wav.display().to_string(),
    ]
}

/// El texto de lo que imprime `sherpa-onnx-offline`: una línea JSON con `"text"`.
pub fn texto_de_salida(salida: &str) -> String {
    salida
        .lines()
        .filter(|l| l.trim_start().starts_with('{'))
        .filter_map(|l| serde_json::from_str::<Value>(l.trim()).ok())
        .filter_map(|v| v.get("text").and_then(|t| t.as_str()).map(|t| t.trim().to_string()))
        .last()
        .unwrap_or_default()
}

fn transcribir(modelo: &Path, hilos: u64, idioma: &str, muestras: &[f32]) -> Result<String, String> {
    if !modelo.join("encoder.int8.onnx").is_file() || !modelo.join("tokens.txt").is_file() {
        return Err("Falta el modelo de dictado: instala Canary en Perfil → Voz y dictado.".into());
    }
    let (wav, fuera) = (temporal("wav"), temporal("txt"));
    escribir_wav(&wav, muestras)?;
    let mut cmd = motor("sherpa-onnx-offline")?;
    cmd.args(argumentos_canary(modelo, hilos, idioma, &wav));
    let r = correr(cmd, &wav.with_extension("log"), Some(&fuera), || false, Duration::from_secs(300));
    let salida = fs::read_to_string(&fuera).unwrap_or_default();
    let _ = fs::remove_file(&wav);
    let _ = fs::remove_file(&fuera);
    r?;
    Ok(texto_de_salida(&salida))
}

// ---------- Escuchar ----------

fn nivel(ended: bool, level: f32) {
    if let Some(app) = APP.get() {
        let _ = app.emit("pyro-voice-level", json!({ "level": level, "ended": ended }));
    }
}

/// Graba hasta el silencio, el límite de tiempo o una orden, y devuelve el audio (16 kHz mono) y si alguien habló.
fn grabar(max_s: f64, silencio_s: f64) -> Result<(Vec<f32>, bool, u8), String> {
    let host = cpal::default_host();
    let dispositivo = host.default_input_device().ok_or("No hay micrófono: conecta uno o revisa el permiso del sistema.")?;
    let cfg = dispositivo.default_input_config().map_err(|e| format!("No se pudo abrir el micrófono: {e}"))?;
    let (canales, tasa) = (cfg.channels() as usize, cfg.sample_rate().0);
    let buf: Arc<Mutex<Vec<f32>>> = Arc::new(Mutex::new(Vec::new()));
    let rem = Arc::new(Mutex::new(Remuestreo::nuevo(tasa)));
    let recoger: Arc<dyn Fn(&[f32]) + Send + Sync> = {
        let buf = buf.clone();
        Arc::new(move |d: &[f32]| {
            let mono = rem.lock().unwrap_or_else(|e| e.into_inner()).procesar(d, canales);
            buf.lock().unwrap_or_else(|e| e.into_inner()).extend(mono);
        })
    };
    let fallo = |e: cpal::StreamError| eprintln!("micrófono: {e}");
    let config: cpal::StreamConfig = cfg.clone().into();
    let flujo = match cfg.sample_format() {
        SampleFormat::F32 => {
            let r = recoger.clone();
            dispositivo.build_input_stream(&config, move |d: &[f32], _| r(d), fallo, None)
        }
        SampleFormat::I16 => {
            let r = recoger.clone();
            dispositivo.build_input_stream(&config, move |d: &[i16], _| r(&d.iter().map(|x| *x as f32 / 32768.0).collect::<Vec<_>>()), fallo, None)
        }
        SampleFormat::U16 => {
            let r = recoger.clone();
            dispositivo.build_input_stream(&config, move |d: &[u16], _| r(&d.iter().map(|x| (*x as f32 - 32768.0) / 32768.0).collect::<Vec<_>>()), fallo, None)
        }
        otro => return Err(format!("Formato de micrófono no admitido: {otro:?}")),
    }
    .map_err(|e| format!("No se pudo abrir el micrófono: {e}"))?;
    flujo.play().map_err(|e| format!("No se pudo empezar a grabar: {e}"))?;

    let inicio = Instant::now();
    let (mut visto, mut ruido, mut hablo, mut ultima_voz) = (0usize, 0.01f32, false, Instant::now());
    let orden = loop {
        std::thread::sleep(Duration::from_millis(50));
        let o = ORDEN.load(Ordering::SeqCst);
        if o != 0 {
            break o;
        }
        let trozo: Vec<f32> = {
            let b = buf.lock().unwrap_or_else(|e| e.into_inner());
            let t = b[visto.min(b.len())..].to_vec();
            visto = b.len();
            t
        };
        let v = rms(&trozo);
        nivel(false, (v * 8.0).min(1.0));
        if es_voz(v, ruido) {
            hablo = true;
            ultima_voz = Instant::now();
        } else if !hablo {
            ruido = 0.9 * ruido + 0.1 * v;
        }
        let t = inicio.elapsed().as_secs_f64();
        if t >= max_s || (hablo && ultima_voz.elapsed().as_secs_f64() >= silencio_s) || (!hablo && t >= ESPERA_SIN_VOZ_S) {
            break 0;
        }
    };
    drop(flujo);
    let audio = std::mem::take(&mut *buf.lock().unwrap_or_else(|e| e.into_inner()));
    Ok((audio, hablo, orden))
}

/// Escucha una frase y devuelve lo dicho ("" si nadie habló o se descartó).
fn escuchar(modelo: &Path, hilos: u64, max_s: f64, silencio_s: f64, idioma: &str) -> Result<String, String> {
    {
        let mut en_uso = ESCUCHANDO.lock().unwrap_or_else(|e| e.into_inner());
        if *en_uso {
            return Err("Ya se está escuchando.".into());
        }
        *en_uso = true;
    }
    ORDEN.store(0, Ordering::SeqCst);
    let r = grabar(max_s, silencio_s);
    *ESCUCHANDO.lock().unwrap_or_else(|e| e.into_inner()) = false;
    nivel(true, 0.0);
    let (audio, hablo, orden) = r?;
    // Menos de 0,3 s, o descartado, o sin voz y sin orden de transcribir: no hay nada que leer.
    if orden == 2 || audio.len() < (TASA as usize * 3 / 10) || (!hablo && orden != 1) {
        return Ok(String::new());
    }
    transcribir(modelo, hilos, idioma, &audio)
}

pub fn despachar(op: &str, a: &Value) -> Result<Value, String> {
    match op {
        "listen_once" => {
            let modelo = crate::archivos::ruta(texto(a, "model")?);
            escuchar(&modelo, numero(a, "threads", 4.0) as u64, numero(a, "maxSeconds", 30.0), numero(a, "silenceSeconds", 2.5), a.get("language").and_then(|v| v.as_str()).unwrap_or("es")).map(|t| json!(t))
        }
        "listen_stop" => {
            ORDEN.store(1, Ordering::SeqCst);
            Ok(Value::Null)
        }
        "listen_discard" => {
            ORDEN.store(2, Ordering::SeqCst);
            Ok(Value::Null)
        }
        otro => Err(format!("Operación de dictado desconocida: {otro}")),
    }
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn el_audio_de_otra_tasa_y_canales_sale_mono_a_16_khz() {
        let mut r = Remuestreo::nuevo(48_000);
        // 0,1 s estéreo a 48 kHz, con 0,5 en un canal y 0,3 en el otro (media 0,4).
        let entrada: Vec<f32> = (0..4800).flat_map(|_| [0.5f32, 0.3]).collect();
        let salida = r.procesar(&entrada, 2);
        assert!((salida.len() as i64 - 1600).abs() <= 2, "{}", salida.len());
        assert!(salida.iter().skip(2).all(|m| (m - 0.4).abs() < 1e-5));
        // En dos bloques da lo mismo que en uno: no se pierde el hilo entre ellos.
        let mut d = Remuestreo::nuevo(48_000);
        let (a, b) = entrada.split_at(2000);
        let mut junto = d.procesar(a, 2);
        junto.extend(d.procesar(b, 2));
        assert_eq!(junto.len(), salida.len());
    }

    #[test]
    fn a_16_khz_no_se_cambia_nada() {
        let mut r = Remuestreo::nuevo(16_000);
        let s = r.procesar(&[0.1, 0.2, 0.3], 1);
        assert_eq!(s.len(), 3);
    }

    #[test]
    fn la_voz_se_distingue_del_ruido_de_fondo() {
        assert!(!es_voz(0.005, 0.004));
        assert!(!es_voz(0.02, 0.01), "poco más que el ruido no es voz");
        assert!(es_voz(0.05, 0.01));
        assert!(es_voz(0.013, 0.0), "con silencio total basta el mínimo");
        assert_eq!(rms(&[]), 0.0);
        assert!((rms(&[0.5, -0.5]) - 0.5).abs() < 1e-6);
    }

    #[test]
    fn el_wav_escrito_tiene_su_duracion() {
        let d = std::env::temp_dir().join(format!("pyro-dictado-{}.wav", std::process::id()));
        escribir_wav(&d, &vec![0.25f32; 8000]).unwrap();
        let b = fs::read(&d).unwrap();
        assert_eq!(b.len(), 44 + 16_000);
        assert!((crate::voz::duracion_wav(&b) - 0.5).abs() < 1e-9);
        let _ = fs::remove_file(&d);
    }

    #[test]
    fn el_texto_sale_de_la_linea_json_del_motor() {
        let salida = "Started\n/tmp/a.wav\n{\"lang\": \"\", \"text\": \" Hola, ¿qué tal? \", \"timestamps\": []}\n";
        assert_eq!(texto_de_salida(salida), "Hola, ¿qué tal?");
        assert_eq!(texto_de_salida("nada útil\n"), "");
        assert_eq!(texto_de_salida("{\"text\": \"\"}\n"), "");
    }

    #[test]
    fn los_argumentos_de_canary_llevan_los_archivos_y_el_idioma() {
        let a = argumentos_canary(Path::new("/m/canary"), 99, "es", Path::new("/t/a.wav"));
        let enc = format!("--canary-encoder={}", Path::new("/m/canary").join("encoder.int8.onnx").display());
        assert!(a.contains(&enc) && a.contains(&"--canary-src-lang=es".to_string()) && a.contains(&"--canary-tgt-lang=es".to_string()));
        assert!(a.contains(&"--num-threads=16".to_string()), "los hilos se acotan");
        assert_eq!(a.last().unwrap(), &Path::new("/t/a.wav").display().to_string());
    }

    #[test]
    fn sin_el_modelo_dice_que_hay_que_instalarlo() {
        let e = transcribir(Path::new("/no/existe"), 2, "es", &[0.0; 8000]).unwrap_err();
        assert!(e.contains("Canary"), "{e}");
    }
}
