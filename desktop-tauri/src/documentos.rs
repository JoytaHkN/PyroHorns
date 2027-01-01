//! Documentos del escritorio: texto de PDF y de Word/ePub/PowerPoint, páginas de PDF dibujadas (pdfium) y OCR (Tesseract).
//! Es lo que en el teléfono hacen PDFBox, el dibujado de páginas y el OCR en Kotlin. Las direcciones son `file:///…` o rutas simples.

use crate::archivos::ruta;
use pdfium_render::prelude::*;
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::OnceLock;

/// Tope de un documento (igual que en el teléfono) y de su texto.
const MAX_ARCHIVO: u64 = 30 * 1024 * 1024;
const MAX_TEXTO: usize = 1_500_000;

/// Carpeta con la biblioteca de pdfium (la pone el paquete junto al motor).
static PDFIUM: OnceLock<PathBuf> = OnceLock::new();

pub fn configurar(pdfium: PathBuf) {
    let _ = PDFIUM.set(pdfium);
}

fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}

fn texto<'a>(a: &'a Value, clave: &str) -> Result<&'a str, String> {
    a.get(clave).and_then(|v| v.as_str()).ok_or_else(|| format!("Falta «{clave}»."))
}

fn recortar(mut s: String, max: usize) -> String {
    if s.chars().count() > max {
        s = s.chars().take(max).collect();
    }
    s
}

// ---------- PDF: texto ----------

/// El texto de cada página (vacío donde la página es una foto; ahí entra el OCR).
pub fn paginas_pdf(p: &Path) -> Result<Vec<String>, String> {
    if fs::metadata(p).map_err(err)?.len() > MAX_ARCHIVO {
        return Err("El documento pasa de 30 MB.".into());
    }
    let doc = lopdf::Document::load(p).map_err(err)?;
    let numeros: Vec<u32> = doc.get_pages().keys().copied().collect();
    Ok(numeros.iter().map(|n| doc.extract_text(&[*n]).unwrap_or_default()).collect())
}

// ---------- Word, ePub y PowerPoint ----------

/// Las partes de texto de un .docx, .epub o .pptx, juntas (sin limpiar el XML: lo hace la app, como en el teléfono).
fn leer_zip(p: &Path, tipo: &str) -> Result<String, String> {
    if fs::metadata(p).map_err(err)?.len() > MAX_ARCHIVO {
        return Err("El documento pasa de 30 MB.".into());
    }
    let mut zip = zip::ZipArchive::new(fs::File::open(p).map_err(err)?).map_err(err)?;
    let mut partes: BTreeMap<String, String> = BTreeMap::new();
    let mut total = 0usize;
    for i in 0..zip.len() {
        let mut e = zip.by_index(i).map_err(err)?;
        let nombre = e.name().to_string();
        let diapositiva = if tipo == "pptx" { diapositiva_de(&nombre) } else { None };
        let quiero = match tipo {
            "docx" => nombre == "word/document.xml",
            "pptx" => diapositiva.is_some(),
            _ => nombre.ends_with(".xhtml") || nombre.ends_with(".html") || nombre.ends_with(".htm"),
        };
        if !quiero {
            continue;
        }
        let mut bytes = Vec::new();
        (&mut e).take((MAX_ARCHIVO as usize).saturating_sub(total) as u64).read_to_end(&mut bytes).map_err(err)?;
        total += bytes.len();
        // Las diapositivas en su orden (la 10 después de la 9) y cada nota tras su diapositiva.
        let clave = match &diapositiva {
            Some((numero, es_diapositiva)) => format!("{numero:05}{}", if *es_diapositiva { "a" } else { "b" }),
            None => nombre,
        };
        partes.insert(clave, String::from_utf8_lossy(&bytes).to_string());
    }
    Ok(recortar(partes.into_values().collect::<Vec<_>>().join("\n"), MAX_TEXTO * 3))
}

/// `ppt/slides/slide12.xml` → (12, true); `ppt/notesSlides/notesSlide12.xml` → (12, false).
fn diapositiva_de(nombre: &str) -> Option<(u32, bool)> {
    let (resto, es_diapositiva) = if let Some(r) = nombre.strip_prefix("ppt/slides/slide") {
        (r, true)
    } else {
        (nombre.strip_prefix("ppt/notesSlides/notesSlide")?, false)
    };
    let numero = resto.strip_suffix(".xml")?;
    numero.parse().ok().map(|n| (n, es_diapositiva))
}

fn leer_documento(p: &Path, tipo: &str) -> Result<String, String> {
    match tipo {
        "pdf" => Ok(recortar(paginas_pdf(p)?.join("\n"), MAX_TEXTO)),
        "docx" | "epub" | "pptx" => leer_zip(p, tipo),
        _ => {
            let mut bytes = Vec::new();
            fs::File::open(p).map_err(err)?.take((MAX_TEXTO * 3) as u64).read_to_end(&mut bytes).map_err(err)?;
            Ok(String::from_utf8_lossy(&bytes).to_string())
        }
    }
}

// ---------- PDF: dibujar una página ----------

fn pdfium() -> Result<Pdfium, String> {
    let dir = PDFIUM.get().ok_or("Falta la biblioteca para dibujar PDF (pdfium): reinstala PyroHorns.")?;
    let biblioteca = Pdfium::pdfium_platform_library_name_at_path(dir);
    let enlaces = Pdfium::bind_to_library(biblioteca).map_err(|e| format!("No se pudo cargar pdfium: {e}"))?;
    Ok(Pdfium::new(enlaces))
}

/// Dibuja la página `indice` (desde 0) en un PNG cuyo lado mayor mide `lado` píxeles.
pub fn dibujar_pagina(pdf: &Path, indice: u32, salida: &Path, lado: u32) -> Result<(), String> {
    let pdfium = pdfium()?;
    let doc = pdfium.load_pdf_from_file(&pdf.to_path_buf(), None).map_err(err)?;
    let paginas = doc.pages();
    let total = paginas.len() as i64;
    if i64::from(indice) >= total {
        return Err(format!("El PDF tiene {total} páginas."));
    }
    let pagina = paginas.get(indice as _).map_err(err)?;
    let mayor = pagina.width().value.max(pagina.height().value).max(1.0);
    let config = PdfRenderConfig::new().scale_page_by_factor(lado as f32 / mayor);
    let imagen = pagina.render_with_config(&config).map_err(err)?.as_image().map_err(err)?;
    if let Some(padre) = salida.parent() {
        fs::create_dir_all(padre).map_err(err)?;
    }
    imagen.save(salida).map_err(err)
}

// ---------- OCR con Tesseract ----------

fn tesseract() -> Option<PathBuf> {
    let nombre = if cfg!(windows) { "tesseract.exe" } else { "tesseract" };
    if let Some(path) = std::env::var_os("PATH") {
        if let Some(p) = std::env::split_paths(&path).map(|d| d.join(nombre)).find(|p| p.is_file()) {
            return Some(p);
        }
    }
    // Donde lo deja el instalador de Windows (UB Mannheim).
    ["C:\\Program Files\\Tesseract-OCR\\tesseract.exe", "C:\\Program Files (x86)\\Tesseract-OCR\\tesseract.exe"].iter().map(PathBuf::from).find(|p| p.is_file())
}

/// De la salida TSV de Tesseract al texto (una línea por renglón) y la confianza media de 0 a 100.
pub fn parsear_tsv(tsv: &str) -> (String, f64) {
    let mut lineas: Vec<(String, Vec<String>)> = Vec::new();
    let (mut suma, mut cuenta) = (0.0f64, 0u32);
    for fila in tsv.lines().skip(1) {
        let c: Vec<&str> = fila.splitn(12, '\t').collect();
        if c.len() < 12 || c[0] != "5" {
            continue;
        }
        let palabra = c[11].trim();
        if palabra.is_empty() {
            continue;
        }
        if let Ok(conf) = c[10].parse::<f64>() {
            if conf >= 0.0 {
                suma += conf;
                cuenta += 1;
            }
        }
        let clave = format!("{}-{}-{}", c[2], c[3], c[4]);
        if let Some((k, palabras)) = lineas.last_mut() {
            if *k == clave {
                palabras.push(palabra.to_string());
                continue;
            }
        }
        lineas.push((clave, vec![palabra.to_string()]));
    }
    let texto = lineas.into_iter().map(|(_, p)| p.join(" ")).collect::<Vec<_>>().join("\n");
    (texto, if cuenta == 0 { 0.0 } else { suma / cuenta as f64 })
}

/// Reconoce el texto de una imagen. `carpeta_datos` contiene `tessdata/<idioma>.traineddata` (lo baja la app una vez).
pub fn reconocer(imagen: &Path, carpeta_datos: &Path, idioma: &str) -> Result<Value, String> {
    if !idioma.chars().all(|c| c.is_ascii_alphanumeric() || c == '+' || c == '_') || idioma.is_empty() {
        return Err("Idioma de reconocimiento no válido.".into());
    }
    let exe = tesseract().ok_or(if cfg!(windows) {
        "Falta Tesseract para reconocer texto. Instálalo con «winget install UB-Mannheim.TesseractOCR» y vuelve a intentar."
    } else {
        "Falta Tesseract para reconocer texto. Instálalo con «sudo apt install tesseract-ocr» (o el paquete de tu distribución) y vuelve a intentar."
    })?;
    let mut orden = Command::new(exe);
    orden
        .arg(imagen)
        .arg("stdout")
        .args(["-l", idioma, "--tessdata-dir"])
        .arg(carpeta_datos.join("tessdata"))
        .arg("tsv")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        orden.creation_flags(0x0800_0000);
    }
    let salida = orden.output().map_err(err)?;
    if !salida.status.success() {
        return Err(format!("Tesseract falló: {}", String::from_utf8_lossy(&salida.stderr).lines().last().unwrap_or("sin detalle")));
    }
    let (texto, confianza) = parsear_tsv(&String::from_utf8_lossy(&salida.stdout));
    Ok(json!({ "text": texto, "confidence": confianza }))
}

pub fn despachar(op: &str, a: &Value, cache: &Path) -> Result<Value, String> {
    match op {
        "read_document" => Ok(json!(leer_documento(&ruta(texto(a, "path")?), texto(a, "kind")?)?)),
        "pdf_pages" => Ok(json!(paginas_pdf(&ruta(texto(a, "path")?))?)),
        "pdf_render" => {
            let salida = ruta(texto(a, "out")?);
            dibujar_pagina(&ruta(texto(a, "path")?), a.get("index").and_then(|v| v.as_u64()).unwrap_or(0) as u32, &salida, a.get("maxSide").and_then(|v| v.as_u64()).unwrap_or(1600) as u32)?;
            Ok(json!(salida.to_string_lossy()))
        }
        "ocr_image" => reconocer(&ruta(texto(a, "path")?), &ruta(texto(a, "dataDir")?), texto(a, "language")?),
        "ocr_page" => {
            let carpeta = cache.join("ocr-paginas");
            let png = carpeta.join(format!("p{}-{}.png", std::process::id(), a.get("index").and_then(|v| v.as_u64()).unwrap_or(0)));
            dibujar_pagina(&ruta(texto(a, "path")?), a.get("index").and_then(|v| v.as_u64()).unwrap_or(0) as u32, &png, 2400)?;
            let r = reconocer(&png, &ruta(texto(a, "dataDir")?), texto(a, "language")?);
            let _ = fs::remove_file(&png);
            r
        }
        otro => Err(format!("Operación de documentos desconocida: {otro}")),
    }
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn el_tsv_se_vuelve_texto_y_confianza() {
        let tsv = "level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext\n\
                   1\t1\t0\t0\t0\t0\t0\t0\t100\t100\t-1\t\n\
                   5\t1\t1\t1\t1\t1\t0\t0\t10\t10\t90.0\tHola\n\
                   5\t1\t1\t1\t1\t2\t0\t0\t10\t10\t70.0\tmundo\n\
                   5\t1\t1\t1\t2\t1\t0\t0\t10\t10\t80.0\tadiós\n";
        let (texto, conf) = parsear_tsv(tsv);
        assert_eq!(texto, "Hola mundo\nadiós");
        assert!((conf - 80.0).abs() < 0.001);
    }

    #[test]
    fn sin_palabras_no_hay_confianza() {
        assert_eq!(parsear_tsv("level\tpage_num\n"), (String::new(), 0.0));
    }

    #[test]
    fn las_diapositivas_se_ordenan_y_las_notas_van_despues() {
        assert_eq!(diapositiva_de("ppt/slides/slide12.xml"), Some((12, true)));
        assert_eq!(diapositiva_de("ppt/notesSlides/notesSlide3.xml"), Some((3, false)));
        assert_eq!(diapositiva_de("ppt/slides/_rels/slide1.xml.rels"), None);
        assert!(format!("{:05}a", 9) < format!("{:05}a", 10));
    }

    #[test]
    fn un_idioma_raro_se_rechaza() {
        assert!(reconocer(Path::new("x.png"), Path::new("."), "spa; rm -rf").is_err());
        assert!(reconocer(Path::new("x.png"), Path::new("."), "").is_err());
    }

    #[test]
    fn lee_un_docx_sencillo() {
        use std::io::Write;
        let dir = std::env::temp_dir().join(format!("pyrohorns-doc-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let archivo = dir.join("a.docx");
        let mut z = zip::ZipWriter::new(fs::File::create(&archivo).unwrap());
        z.start_file("word/document.xml", zip::write::SimpleFileOptions::default()).unwrap();
        z.write_all(b"<w:p>Hola</w:p>").unwrap();
        z.finish().unwrap();
        assert!(leer_documento(&archivo, "docx").unwrap().contains("Hola"));
        let _ = fs::remove_dir_all(dir);
    }
}
