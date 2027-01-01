//! Datos de la app (conversaciones, finanzas…) en `datos.json`, cifrados con AES-256-GCM.
//! La clave vive en el llavero del sistema (KWallet o GNOME en Linux, Credential Manager en Windows, Llavero en macOS).
//! Sin llavero, se guardan sin cifrar (como en Electron) y la interfaz lo sabe por `seguro()`.

use aes_gcm::aead::{Aead, AeadCore, KeyInit, OsRng};
use aes_gcm::{Aes256Gcm, Nonce};
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

#[derive(Serialize, Deserialize, Clone)]
struct Elemento {
    enc: bool,
    v: String,
}

pub struct Almacen {
    archivo: PathBuf,
    clave: Option<[u8; 32]>,
    elementos: Mutex<HashMap<String, Elemento>>,
    claros: Mutex<HashMap<String, String>>,
}

/// La clave del llavero; si no existe la crea. `None` si el sistema no tiene llavero.
fn clave_del_llavero() -> Option<[u8; 32]> {
    let entrada = keyring::Entry::new("PyroHorns", "clave-de-datos").ok()?;
    match entrada.get_password() {
        Ok(texto) => B64.decode(texto).ok()?.try_into().ok(),
        Err(keyring::Error::NoEntry) => {
            let nueva = Aes256Gcm::generate_key(OsRng);
            entrada.set_password(&B64.encode(nueva)).ok()?;
            Some(nueva.into())
        }
        Err(_) => None,
    }
}

fn descifrar(clave: &[u8; 32], v: &str) -> Result<String, String> {
    let bytes = B64.decode(v).map_err(|e| e.to_string())?;
    if bytes.len() < 13 {
        return Err("dato cifrado incompleto".into());
    }
    let (nonce, cifrado) = bytes.split_at(12);
    let cifra = Aes256Gcm::new_from_slice(clave).map_err(|e| e.to_string())?;
    let claro = cifra.decrypt(Nonce::from_slice(nonce), cifrado).map_err(|_| "no se pudo descifrar".to_string())?;
    String::from_utf8(claro).map_err(|e| e.to_string())
}

fn cifrar(clave: &[u8; 32], texto: &str) -> Result<String, String> {
    let cifra = Aes256Gcm::new_from_slice(clave).map_err(|e| e.to_string())?;
    let nonce = Aes256Gcm::generate_nonce(&mut OsRng);
    let cifrado = cifra.encrypt(&nonce, texto.as_bytes()).map_err(|_| "no se pudo cifrar".to_string())?;
    let mut todo = nonce.to_vec();
    todo.extend(cifrado);
    Ok(B64.encode(todo))
}

impl Almacen {
    /// Abre el almacén. Si hay datos cifrados y el llavero no los abre, devuelve error: la app no debe seguir
    /// (guardaría vacío encima de los datos del usuario).
    pub fn abrir(carpeta: &Path) -> Result<Self, String> {
        let archivo = carpeta.join("datos.json");
        let elementos: HashMap<String, Elemento> = fs::read_to_string(&archivo)
            .ok()
            .and_then(|t| serde_json::from_str(&t).ok())
            .unwrap_or_default();
        let hay_cifrados = elementos.values().any(|e| e.enc);
        let clave = clave_del_llavero();
        if hay_cifrados && clave.is_none() {
            return Err("No se pudo abrir el llavero del sistema. Desbloquéalo y vuelve a abrir la app.".into());
        }
        let mut claros = HashMap::new();
        for (k, e) in &elementos {
            let texto = if e.enc {
                descifrar(&clave.unwrap_or([0; 32]), &e.v)
                    .map_err(|_| "No se pudo abrir el llavero del sistema. Desbloquéalo y vuelve a abrir la app.".to_string())?
            } else {
                e.v.clone()
            };
            claros.insert(k.clone(), texto);
        }
        Ok(Self { archivo, clave, elementos: Mutex::new(elementos), claros: Mutex::new(claros) })
    }

    pub fn seguro(&self) -> bool {
        self.clave.is_some()
    }

    /// Todo en claro, para entregárselo a la interfaz al abrir la ventana.
    pub fn todo(&self) -> HashMap<String, String> {
        self.claros.lock().unwrap().clone()
    }

    pub fn poner(&self, clave: &str, valor: &str) -> Result<(), String> {
        let elemento = match &self.clave {
            Some(k) => Elemento { enc: true, v: cifrar(k, valor)? },
            None => Elemento { enc: false, v: valor.to_string() },
        };
        let mut elementos = self.elementos.lock().unwrap();
        elementos.insert(clave.to_string(), elemento);
        self.claros.lock().unwrap().insert(clave.to_string(), valor.to_string());
        if let Some(dir) = self.archivo.parent() {
            fs::create_dir_all(dir).map_err(|e| e.to_string())?;
        }
        let temporal = self.archivo.with_extension("json.tmp");
        fs::write(&temporal, serde_json::to_string(&*elementos).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = fs::set_permissions(&temporal, fs::Permissions::from_mode(0o600));
        }
        fs::rename(&temporal, &self.archivo).map_err(|e| e.to_string())
    }
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn cifra_y_descifra() {
        let clave = [7u8; 32];
        let c = cifrar(&clave, "hola").unwrap();
        assert_ne!(c, "hola");
        assert_eq!(descifrar(&clave, &c).unwrap(), "hola");
    }

    #[test]
    fn otra_clave_no_abre() {
        let c = cifrar(&[1u8; 32], "secreto").unwrap();
        assert!(descifrar(&[2u8; 32], &c).is_err());
    }
}
