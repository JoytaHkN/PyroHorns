/**
 * P058 A: el Arsenal OSINT en el teléfono. La lista vive en Documentos/arsenal/tools.json; aquí se recuerda de qué versión es, su
 * huella y las favoritas. La primera descarga exige la huella fijada; «Actualizar» baja la última versión del repositorio y solo la
 * usa si tiene la forma esperada (si no, sigue la anterior).
 */
import { downloadFile, fileSha256 } from '@pyrohorns/llama';
import { Directory, File, Paths } from 'expo-file-system';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ARSENAL_COMMIT, ARSENAL_HEAD_API, ARSENAL_SHA256, arsenalUrl, leerArsenal, type HerramientaOsint } from '@/lib/arsenal-osint';
import { plainPath } from '@/lib/model-files';
import { persistStorage } from './storage';

interface Arsenal {
  /** Versión (commit) y huella de la lista guardada; null si aún no se bajó. */
  commit: string | null;
  sha256: string | null;
  fecha: number | null;
  favoritas: string[];
  alternarFavorita: (id: string) => void;
  guardada: (commit: string, sha256: string) => void;
}

export const useArsenal = create<Arsenal>()(
  persist(
    (set) => ({
      commit: null,
      sha256: null,
      fecha: null,
      favoritas: [],
      alternarFavorita: (id) => set((s) => ({ favoritas: s.favoritas.includes(id) ? s.favoritas.filter((x) => x !== id) : [...s.favoritas, id] })),
      guardada: (commit, sha256) => set({ commit, sha256, fecha: Date.now() }),
    }),
    { name: 'pyrohorns-arsenal', storage: persistStorage, version: 1 },
  ),
);

const carpeta = () => new Directory(Paths.document, 'arsenal');
const archivo = () => new File(carpeta(), 'tools.json');

/** Lee la lista guardada; null si no hay o está dañada. */
export function listaGuardada(): HerramientaOsint[] | null {
  try {
    const f = archivo();
    return f.exists ? leerArsenal(JSON.parse(f.textSync())) : null;
  } catch {
    return null;
  }
}

/** Baja una versión a un archivo aparte, la comprueba y solo entonces reemplaza la guardada. */
async function bajar(commit: string, huella: string | null): Promise<{ lista: HerramientaOsint[]; sha256: string }> {
  const dir = carpeta();
  if (!dir.exists) dir.create({ intermediates: true });
  const tmp = new File(dir, 'tools.nuevo.json');
  if (tmp.exists) tmp.delete();
  const ok = await downloadFile(arsenalUrl(commit), plainPath(tmp.uri));
  if (!ok || !tmp.exists) throw new Error('No se pudo descargar la lista (¿hay internet?).');
  const sha256 = (await fileSha256(plainPath(tmp.uri))).toLowerCase();
  if (huella && sha256 !== huella) {
    tmp.delete();
    throw new Error('La lista descargada no coincide con la huella esperada; no se usó.');
  }
  const lista = leerArsenal(JSON.parse(await tmp.text()));
  if (!lista) {
    tmp.delete();
    throw new Error('La lista descargada no tiene la forma esperada; se mantiene la anterior.');
  }
  const final = archivo();
  if (final.exists) final.delete();
  await tmp.move(final);
  useArsenal.getState().guardada(commit, sha256);
  return { lista, sha256 };
}

/** Primera vez: la versión revisada, con su huella fijada. */
export const bajarPrimeraVez = () => bajar(ARSENAL_COMMIT, ARSENAL_SHA256);

/** «Actualizar»: la última versión del repositorio. Devuelve null si ya era la última. */
export async function actualizar(): Promise<{ lista: HerramientaOsint[]; sha256: string; commit: string } | null> {
  const res = await fetch(ARSENAL_HEAD_API, { headers: { Accept: 'application/vnd.github+json' } });
  if (!res.ok) throw new Error(`GitHub respondió ${res.status}. Inténtalo más tarde.`);
  const commit = String(((await res.json()) as { sha?: unknown }).sha ?? '');
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error('GitHub no dio una versión válida.');
  if (commit === useArsenal.getState().commit && archivo().exists) return null;
  const r = await bajar(commit, null);
  return { ...r, commit };
}
