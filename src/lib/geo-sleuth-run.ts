/**
 * P070: parte nativa de «Deducir ubicación con IA» en fotos sin GPS (lo puro está en `geo-sleuth.ts`).
 * Copia la foto a `/workspace/geo-sleuth/<id>/` (carpeta enlazada entre Android y Debian), lanza la cadena de agentes de
 * «Estudia con…» (OpenCode y luego Claude Code; el modelo del teléfono no sirve porque no usa habilidades) con `runJob`
 * (aviso en marcha + Transferencias + cancelar) y lee `result.json` completo con `expo-file-system` (sin corte de consola).
 */
import { linuxState } from '@pyrohorns/llama/src/terminal';
import { File } from 'expo-file-system';
import { makeDirectoryAsync, copyAsync } from 'expo-file-system/legacy';
import { hostPath } from './attachments';
import { ordenAgente } from './animacion';
import { diag } from './diag-log';
import { esAgente } from './estudio-modelo';
import { conEstudio } from './estudio-run';
import { CARPETA_GEO, parseGeoResultado, pasoGeoAvanzado, scriptGeoSleuth, textoPedidoGeo, PASOS_GEO, type GeoDeduccion } from './geo-sleuth';
import { runJob } from './linux-job';

const cancelado = (): Error => Object.assign(new Error('Cancelado'), { name: 'AbortError' });

/** Ruta de Debian vista desde el teléfono (para `expo-file-system`). */
export const enTelefonoGeo = (ruta: string): string => `file://${hostPath(ruta, linuxState('debian').workspace)}`;

function extensionDe(uri: string): string {
  const limpio = uri.split(/[?#]/)[0] ?? '';
  const m = /\.(jpe?g|png|webp|heic|heif)$/i.exec(limpio);
  return m ? m[0].toLowerCase() : '.jpg';
}

export interface OpcionesGeoRun {
  signal?: AbortSignal;
  /** Agente que está intentándolo ahora (p. ej. «Claude Code · Sonnet»). */
  onTurno?: (agente: string) => void;
  /** Paso actual (0..4 de `PASOS_GEO`) para la lista en vivo. */
  onPaso?: (paso: number) => void;
  /** Líneas sueltas útiles para mostrar detalle (sin ruido de descargas). */
  onDetalle?: (texto: string) => void;
  /** «Estudia con…» cuya cadena se usa (por defecto la automática: OpenCode → Claude Code). */
  nombreEstudio?: string;
}

/**
 * Deduce dónde se tomó una foto sin GPS. Devuelve `GeoDeduccion` (también `ok: false` cuando el agente explica qué faltó
 * en vez de inventar coordenadas). Lanza error solo si no hay agente/Debian, falló la preparación o se canceló.
 */
export async function deducirUbicacionSinGps(uri: string, o: OpcionesGeoRun = {}): Promise<GeoDeduccion> {
  if (!linuxState('debian').installed) throw new Error('Para deducir la ubicación hace falta Debian (Perfil → Linux) con OpenCode o Claude Code.');
  const id = `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e4).toString(36)}`;
  const carpeta = `${CARPETA_GEO}/${id}`;
  const foto = `foto${extensionDe(uri)}`;

  o.onPaso?.(0);
  // Copiar desde el lado del teléfono a la carpeta enlazada (como hace el Taller con sus adjuntos): llega intacta, sin pasar por la consola.
  const destinoDir = enTelefonoGeo(carpeta);
  await makeDirectoryAsync(destinoDir, { intermediates: true });
  await copyAsync({ from: uri, to: `${destinoDir}/${foto}` });

  const pedido = textoPedidoGeo(foto);
  let probados = 0;
  let paso = 0;

  const { valor } = await conEstudio(
    o.nombreEstudio ?? 'ubicar-foto',
    async (t) => {
      const orden = t.modelId && esAgente(t.modelId) ? ordenAgente(t.modelId, pedido) : null;
      if (!orden) return null;
      probados++;
      o.onTurno?.(t.etiqueta);
      let cancelar: (() => void) | null = null;
      const alCortar = () => cancelar?.();
      o.signal?.addEventListener('abort', alCortar);
      try {
        const script = scriptGeoSleuth({ carpeta, orden });
        const { output } = await runJob(script, false, `Ubicando foto con ${t.etiqueta}…`, (linea) => {
          const l = linea.trim();
          if (!l || l.startsWith('@@')) return;
          const siguiente = pasoGeoAvanzado(l, paso);
          if (siguiente !== paso) {
            paso = siguiente;
            o.onPaso?.(paso);
          }
          // Solo líneas que aportan a la vista de progreso (los scripts de geo-sleuth y los hitos del guion).
          if (/intake|board\.py|ocr|overpass|osm|sat_scan|terrain|sun\.py|geo\.py|evidence|Instalando|Descargando|Navegador listo|Comprobando el entorno/i.test(l)) {
            o.onDetalle?.(l.slice(0, 120));
          }
        }, (c) => { cancelar = c; }, {
          route: '/ubicar-foto',
          describe: (l) => {
            if (!l || l.startsWith('@@')) return null;
            if (outputEsRuido(l)) return null;
            const nombres = PASOS_GEO[paso];
            return { percent: null, detail: nombres ? nombres.slice(0, 80) : l.slice(0, 80) };
          },
        });
        if (o.signal?.aborted) throw cancelado();
        if (output.includes('@@SIN_GEO')) throw new Error('No se pudo descargar la habilidad geo-sleuth (revisa la conexión a internet).');
        if (output.includes('@@UV_ERROR') || output.includes('@@UV_ARCH')) throw new Error('No se pudo instalar `uv` en Debian (o tu procesador no es ARM64/x86-64).');
        const m = /@@GEO_JSON_OK:(\/[^\n]+)/.exec(output);
        if (m?.[1]) {
          let texto: string | null = null;
          try {
            texto = await new File(enTelefonoGeo(m[1].trim())).text();
          } catch {
            texto = null;
          }
          const deducida = texto != null ? parseGeoResultado(texto, t.etiqueta) : null;
          if (deducida) {
            diag('geo_sleuth', 'resultado', { agente: t.etiqueta, ok: deducida.ok, confianza: deducida.confidence });
            return deducida;
          }
        }
        // No dejó un JSON válido: dejamos que el siguiente agente de la cadena lo intente (relevo de Estudio).
        throw new Error(`${t.etiqueta} terminó sin dejar un resultado válido. Puede que la foto necesite más tiempo o que el modelo no usara las herramientas.`);
      } finally {
        o.signal?.removeEventListener('abort', alCortar);
      }
    },
    { ...(o.signal ? { signal: o.signal } : {}) },
  ).catch((e: unknown) => {
    if (o.signal?.aborted) throw cancelado();
    if (!probados) {
      throw new Error('Para deducir la ubicación sin GPS hace falta OpenCode o Claude Code instalado y con sesión (Perfil → Inicio de sesión, o «Instalar todo»). El modelo del teléfono no puede usar geo-sleuth.');
    }
    throw e;
  });

  o.onPaso?.(PASOS_GEO.length - 1);
  return valor;
}

function outputEsRuido(l: string): boolean {
  return /^(Reading|Building dependency|Downloading|Downloaded|Installed|Prepared|Creating virtual|Resolved|Audited)\b/i.test(l) || /^\s*$/.test(l);
}
