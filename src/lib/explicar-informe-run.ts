/**
 * P071 (parte 2, función «explicar-diagnostico»): parte nativa. Deja el informe recortado en una carpeta de Debian y lanza la cadena de
 * «Estudia con…» (el modelo de Go de la actividad «depuración» → Claude Code) para que el agente lo lea y deje `explicacion.md`, que se
 * lee completo con expo-file-system. El catastro se apunta dentro de `conEstudio`.
 *
 * Decisión del usuario (2026-12-31): si el informe lleva sus textos («Incluir textos» activado) y lo va a leer Claude, se avisa antes
 * y se envía solo si confirma; si no, sigue con el siguiente modelo que no salga a internet con esos textos.
 */
import { linuxState } from '@pyrohorns/llama/src/terminal';
import { File } from 'expo-file-system';
import { makeDirectoryAsync } from 'expo-file-system/legacy';
import { hostPath } from './attachments';
import { ordenAgente } from './animacion';
import { CARPETA_EXPLICAR, informeLlevaTextos, limpiarExplicacion, recortarInforme, scriptExplicar, textoPedidoExplicar } from './explicar-informe';
import { esAgente } from './estudio-modelo';
import { conEstudio, turnosDe } from './estudio-run';
import { runJob } from './linux-job';

const cancelado = (): Error => Object.assign(new Error('Cancelado'), { name: 'AbortError' });
const enTelefono = (ruta: string): string => `file://${hostPath(ruta, linuxState('debian').workspace)}`;
const esClaude = (modelId: string | undefined): boolean => !!modelId && modelId.startsWith('claude-code:');

export interface OpcionesExplicar {
  signal?: AbortSignal;
  /** Con qué agente se está intentando ahora (para mostrarlo). */
  onTurno?: (agente: string) => void;
  /** Decisión 3: antes de enviar a Claude un informe con textos del usuario, pide permiso (true = enviar). */
  pedirConfirmacionClaude?: () => Promise<boolean>;
}

export interface Explicacion {
  /** Markdown con «En pocas palabras», «Posibles problemas» y «Qué puedes hacer». */
  markdown: string;
  /** Quién lo explicó (p. ej. «OpenCode Go · GLM-5.4» o «Claude Code · Sonnet»). */
  agente: string;
  /** Letras del informe que no se enviaron por tamaño (0 si fue entero). */
  recortado: number;
}

/** Explica el informe. Lanza si no hay Debian ni agente, si se cancela o si nadie pudo explicarlo. */
export async function explicarInforme(informe: string, o: OpcionesExplicar = {}): Promise<Explicacion> {
  if (!linuxState('debian').installed) throw new Error('Para explicar el informe hace falta Debian (Perfil → Linux) con OpenCode o Claude Code.');
  const id = `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e4).toString(36)}`;
  const carpeta = `${CARPETA_EXPLICAR}/${id}`;
  const { texto, recortado } = recortarInforme(informe);
  const conTextos = informeLlevaTextos(informe);

  // El informe llega entero hasta la carpeta enlazada (sin pasar por la consola): el agente lo lee con su herramienta de archivos.
  const destinoDir = enTelefono(carpeta);
  await makeDirectoryAsync(destinoDir, { intermediates: true });
  await new File(`${destinoDir}/informe.txt`).write(texto);

  const pedido = textoPedidoExplicar();
  const turnos = turnosDe('explicar-diagnostico');
  let indice = 0;
  let probados = 0;
  /** El usuario no quiso enviarlo a Claude: ese error se explica solo y no se sustituye por el de «falta un agente». */
  let rechazado = false;

  const { valor } = await conEstudio(
    'explicar-diagnostico',
    async (t) => {
      const ultimo = indice === turnos.length - 1;
      indice++;
      const orden = t.modelId && esAgente(t.modelId) ? ordenAgente(t.modelId, pedido) : null;
      if (!orden) return null; // el modelo del teléfono no lee archivos por la terminal: se salta
      if (conTextos && esClaude(t.modelId)) {
        const permitido = o.pedirConfirmacionClaude ? await o.pedirConfirmacionClaude() : false;
        if (!permitido) {
          rechazado = true;
          if (ultimo) throw new Error('No se envió a Claude, como pediste. Para explicarlo sin que salgan tus textos, apaga «Incluir textos» en Diagnóstico, genera el informe de nuevo y vuelve a explicar.');
          return null; // sigue con el siguiente de la cadena, que no es Claude
        }
      }
      probados++;
      o.onTurno?.(t.etiqueta);
      let cancelar: (() => void) | null = null;
      const alCortar = () => cancelar?.();
      o.signal?.addEventListener('abort', alCortar);
      try {
        const { output } = await runJob(scriptExplicar({ carpeta, orden }), false, `Explicando el informe con ${t.etiqueta}…`, undefined, (c) => {
          cancelar = c;
        }, { route: '/diagnostico' });
        if (o.signal?.aborted) throw cancelado();
        const m = /@@EXPL_OK:(\/[^\n]+)/.exec(output);
        if (m?.[1]) {
          let crudo: string | null = null;
          try {
            crudo = await new File(enTelefono(m[1].trim())).text();
          } catch {
            crudo = null;
          }
          const markdown = limpiarExplicacion(crudo);
          if (markdown) return { markdown, agente: t.etiqueta, recortado };
        }
        throw new Error(`${t.etiqueta} no dejó la explicación. Puede que necesitara más tiempo.`);
      } finally {
        o.signal?.removeEventListener('abort', alCortar);
      }
    },
    { ...(o.signal ? { signal: o.signal } : {}) },
  ).catch((e: unknown) => {
    if (o.signal?.aborted) throw cancelado();
    if (!probados && !rechazado) throw new Error('Para explicar el informe hace falta OpenCode o Claude Code instalado y con sesión (Perfil → Inicio de sesión). El modelo del teléfono no puede leer el informe por la terminal.');
    throw e;
  });
  return valor;
}
