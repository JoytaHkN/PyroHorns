/**
 * P071 (parte 2, función «describir-foto»): parte nativa. Copia la foto a una carpeta de Debian y lanza la cadena de «Estudia con…»
 * (modelo de visión de Go por el reparto → Claude Code) para que el agente la lea y deje `descripcion.md`, que se lee completo con
 * expo-file-system. La foto no sale a internet. El catastro se apunta dentro de `conEstudio` (función «describir-foto»).
 */
import { linuxState } from '@pyrohorns/llama/src/terminal';
import { File } from 'expo-file-system';
import { makeDirectoryAsync, copyAsync } from 'expo-file-system/legacy';
import { hostPath } from './attachments';
import { ordenAgente } from './animacion';
import { CARPETA_DESCRIBIR, limpiarDescripcion, scriptDescribir, textoPedidoDescribir } from './describir-foto';
import { esAgente } from './estudio-modelo';
import { conEstudio } from './estudio-run';
import { runJob } from './linux-job';

const cancelado = (): Error => Object.assign(new Error('Cancelado'), { name: 'AbortError' });
const enTelefono = (ruta: string): string => `file://${hostPath(ruta, linuxState('debian').workspace)}`;

function extensionDe(uri: string): string {
  const limpio = uri.split(/[?#]/)[0] ?? '';
  const m = /\.(jpe?g|png|webp|heic|heif)$/i.exec(limpio);
  return m ? m[0].toLowerCase() : '.jpg';
}

export interface OpcionesDescribir {
  signal?: AbortSignal;
  onTurno?: (agente: string) => void;
}

/** Describe una foto. Devuelve el Markdown de la descripción. Lanza si no hay Debian/agente, si se cancela o si ningún agente la describe. */
export async function describirFoto(uri: string, o: OpcionesDescribir = {}): Promise<string> {
  if (!linuxState('debian').installed) throw new Error('Para describir la foto hace falta Debian (Perfil → Linux) con OpenCode o Claude Code.');
  const id = `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e4).toString(36)}`;
  const carpeta = `${CARPETA_DESCRIBIR}/${id}`;
  const foto = `foto${extensionDe(uri)}`;

  const destinoDir = enTelefono(carpeta);
  await makeDirectoryAsync(destinoDir, { intermediates: true });
  await copyAsync({ from: uri, to: `${destinoDir}/${foto}` });

  const pedido = textoPedidoDescribir(foto);
  let probados = 0;

  const { valor } = await conEstudio(
    'describir-foto',
    async (t) => {
      const orden = t.modelId && esAgente(t.modelId) ? ordenAgente(t.modelId, pedido) : null;
      if (!orden) return null; // el modelo del teléfono no puede leer la imagen por la terminal: se salta
      probados++;
      o.onTurno?.(t.etiqueta);
      let cancelar: (() => void) | null = null;
      const alCortar = () => cancelar?.();
      o.signal?.addEventListener('abort', alCortar);
      try {
        const { output } = await runJob(scriptDescribir({ carpeta, orden }), false, `Describiendo la foto con ${t.etiqueta}…`, undefined, (c) => {
          cancelar = c;
        }, { route: '/ubicar-foto' });
        if (o.signal?.aborted) throw cancelado();
        const m = /@@DESC_OK:(\/[^\n]+)/.exec(output);
        if (m?.[1]) {
          let texto: string | null = null;
          try {
            texto = await new File(enTelefono(m[1].trim())).text();
          } catch {
            texto = null;
          }
          const limpio = limpiarDescripcion(texto);
          if (limpio) return limpio;
        }
        throw new Error(`${t.etiqueta} no dejó una descripción. Puede que el modelo no vea imágenes o que necesite más tiempo.`);
      } finally {
        o.signal?.removeEventListener('abort', alCortar);
      }
    },
    { ...(o.signal ? { signal: o.signal } : {}) },
  ).catch((e: unknown) => {
    if (o.signal?.aborted) throw cancelado();
    if (!probados) throw new Error('Para describir la foto hace falta OpenCode o Claude Code instalado y con sesión (Perfil → Inicio de sesión). El modelo del teléfono no puede leer la imagen por la terminal.');
    throw e;
  });

  return valor;
}
