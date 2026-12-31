/**
 * P057: eliminar un proyecto del Taller. «Del teléfono» lo manda a la papelera (7 días, recuperable, con sus conversaciones) y
 * GitHub no se toca. «También en GitHub» pide, en este orden y sin saltos: copia de seguridad en .zip, escribir «dueño/nombre»,
 * huella o PIN del teléfono y 10 s de espera; además ofrece archivar (reversible) en su lugar.
 */
import { terminalQueue } from '@pyrohorns/llama/src/terminal';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Numero } from '@/components/pasos';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { Spinner } from '@/components/spinner';
import { T } from '@/components/text';
import { hasAllFilesAccess } from '@pyrohorns/llama';
import { runJob } from '@/lib/linux-job';
import { authenticate, hasDeviceSecurity } from '@/lib/notes-lock';
import {
  DIAS_PAPELERA,
  ESPERA_GITHUB_S,
  PERMISO_BORRAR,
  archivarRepoScript,
  borrarRepoScript,
  carpetaRespaldo,
  eliminable,
  faltaPermisoBorrar,
  infoScript,
  leerInfo,
  leerZip,
  nombreConfirmado,
  respaldoScript,
  seDeberiaSubir,
  tamano,
  type InfoProyecto,
} from '@/lib/papelera-taller';
import { publishScript } from '@/lib/projects';
import { useAgent } from '@/store/agent';
import { usePapeleraTaller } from '@/store/papelera-taller';
import { useSettings } from '@/store/settings';
import { useConvs } from '@/store/taller-conversaciones';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';

const ultimas = (salida: string) => salida.split('\n').filter(Boolean).slice(-4).join('\n');

export default function TallerEliminar() {
  const pal = usePalette();
  const { path = '', name = '', modo = 'telefono' } = useLocalSearchParams<{ path?: string; name?: string; modo?: string }>();
  const github = modo === 'github';
  const share = useSettings((s) => s.modelAccess) === 'all' && hasAllFilesAccess();
  const convs = useConvs((s) => s.list.filter((c) => c.path === path).length);
  const ocupado = useAgent((s) => s.chats[path]?.busy ?? false);
  const [info, setInfo] = useState<InfoProyecto | null | undefined>(undefined);
  const [trabajo, setTrabajo] = useState<string | null>(null);
  const [zip, setZip] = useState<string | null>(null);
  const [escrito, setEscrito] = useState('');
  const [huella, setHuella] = useState(false);
  const [espera, setEspera] = useState<number | null>(null);

  const leer = () => {
    setInfo(undefined);
    void runJob(infoScript(path), share, 'Revisando el proyecto…')
      .then(({ code, output }) => setInfo(code === 0 ? leerInfo(output) : null))
      .catch(() => setInfo(null));
  };
  useEffect(() => {
    if (eliminable(path)) leer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);

  // La espera de 10 s empieza al confirmar con la huella.
  useEffect(() => {
    if (espera === null || espera <= 0) return;
    const t = setTimeout(() => setEspera(espera - 1), 1000);
    return () => clearTimeout(t);
  }, [espera]);

  if (!eliminable(path)) {
    return (
      <Screen>
        <BackHeader title="Eliminar proyecto" />
        <View style={{ padding: 16 }}>
          <T size={13}>Solo se pueden eliminar desde aquí los proyectos de la carpeta de trabajo de Linux (/workspace). Las carpetas del teléfono se quitan de la lista.</T>
        </View>
      </Screen>
    );
  }

  const repo = info?.repo ?? null;
  const conTrabajo = async (titulo: string, f: () => Promise<void>) => {
    if (trabajo) return;
    setTrabajo(titulo);
    try {
      await f();
    } catch (e) {
      Alert.alert('No se pudo', e instanceof Error ? e.message : 'Inténtalo otra vez.');
    } finally {
      setTrabajo(null);
    }
  };

  /** A la papelera: guarda el chat vivo en sus conversaciones (vuelve si se recupera) y lo oculta. */
  const aLaPapelera = () => {
    useAgent.getState().reset(path);
    usePapeleraTaller.getState().enviar(path, name);
  };

  const subirPrimero = () =>
    conTrabajo('Subiendo…', async () => {
      const { code, output } = await runJob(publishScript(path, name), share, `Subiendo ${name}…`);
      if (code !== 0) Alert.alert('No se pudo subir', ultimas(output));
      else Alert.notice('Subido', 'Ya está todo en GitHub.');
      leer();
    });

  const eliminarDelTelefono = () =>
    Alert.alert(`¿Eliminar «${name}» del teléfono?`, `Va a la papelera del Taller ${DIAS_PAPELERA} días, con sus conversaciones; desde ahí se recupera.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: () => {
          aLaPapelera();
          Alert.notice('En la papelera', `«${name}» se borra en ${DIAS_PAPELERA} días. Lo puedes recuperar desde la papelera del Taller.`);
          router.back();
        },
      },
    ]);

  const respaldar = () =>
    conTrabajo('Copiando…', async () => {
      if (!repo) return;
      const { code, output } = await runJob(respaldoScript(repo, carpetaRespaldo(share), new Date()), share, `Copia de ${repo}…`);
      const ruta = code === 0 ? leerZip(output) : null;
      if (!ruta) return Alert.alert('No se pudo hacer la copia', `Sin copia no se puede borrar en GitHub.\n${ultimas(output)}`);
      setZip(ruta);
    });

  const confirmarHuella = () =>
    conTrabajo('Esperando la huella…', async () => {
      if (!(await hasDeviceSecurity())) {
        return Alert.alert('Falta el bloqueo del teléfono', 'Para borrar en GitHub hace falta confirmar con la huella o el PIN del teléfono. Activa un bloqueo de pantalla en los ajustes de Android y vuelve.');
      }
      if (await authenticate(`Eliminar ${repo} en GitHub`, true)) {
        setHuella(true);
        setEspera(ESPERA_GITHUB_S);
      }
    });

  const borrarEnGitHub = () =>
    conTrabajo('Eliminando en GitHub…', async () => {
      if (!repo) return;
      const { code, output } = await runJob(borrarRepoScript(repo), share, `Eliminando ${repo}…`);
      if (code !== 0) {
        if (faltaPermisoBorrar(output)) {
          return Alert.alert('Falta el permiso para borrar', 'Tu sesión de GitHub en la app no puede borrar repositorios. Dale el permiso en la terminal (GitHub muestra un código para confirmarlo) y vuelve a tocar «Eliminar para siempre».', [
            { text: 'Ahora no', style: 'cancel' },
            {
              text: 'Dar el permiso',
              onPress: () => {
                terminalQueue('debian#github', `${PERMISO_BORRAR}\r`);
                router.push({ pathname: '/terminal/[kind]', params: { kind: 'debian', session: 'github' } });
              },
            },
          ]);
        }
        return Alert.alert('No se pudo eliminar en GitHub', ultimas(output));
      }
      aLaPapelera();
      Alert.alert('Eliminado en GitHub', `«${repo}» ya no existe en GitHub. La copia quedó en:\n${zip}\n\nLa carpeta del teléfono está en la papelera del Taller ${DIAS_PAPELERA} días.`);
      router.back();
    });

  const archivar = () =>
    Alert.alert(`¿Archivar ${repo}?`, 'Queda en solo lectura en GitHub (nadie puede subir cambios) y se puede reactivar desde su página de ajustes. No borra nada.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Archivar',
        onPress: () =>
          void conTrabajo('Archivando…', async () => {
            const { code, output } = await runJob(archivarRepoScript(repo!), share, `Archivando ${repo}…`);
            if (code !== 0) Alert.alert('No se pudo archivar', ultimas(output));
            else Alert.notice('Archivado', `${repo} quedó en solo lectura.`);
          }),
      },
    ]);

  const pasoNombre = !!zip && !!repo && nombreConfirmado(escrito, repo);
  const listo = pasoNombre && huella && espera === 0;
  const estado = (hecho: boolean, antes: boolean) => (hecho ? 'hecho' : antes ? 'actual' : 'pendiente') as 'hecho' | 'actual' | 'pendiente';

  return (
    <Screen keyboard>
      <BackHeader title={github ? 'Eliminar en GitHub' : 'Eliminar del teléfono'} subtitle={name} />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        <Glass raised style={{ borderRadius: 22, padding: 14, gap: 8 }}>
          <T weight="semibold">Qué se elimina</T>
          {info === undefined ? (
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <Spinner />
              <T size={13} tone="muted">Revisando el proyecto…</T>
            </View>
          ) : info === null ? (
            <T size={13} tone="muted">No se pudo revisar el proyecto (¿está instalado Debian?).</T>
          ) : (
            <>
              <T size={13}>{`📁 ${info.archivos.toLocaleString('es')} archivos · ${tamano(info.kb)}`}</T>
              <T size={13}>{`💬 ${convs} ${convs === 1 ? 'conversación' : 'conversaciones'} del Taller`}</T>
              <T size={13}>{repo ? (github ? `☁️ En GitHub: se borra ${repo}` : `☁️ En GitHub: no se toca (${repo})`) : '☁️ No está en GitHub'}</T>
              <T size={12} tone="muted">El consumo registrado del proyecto se conserva en «Uso».</T>
            </>
          )}
        </Glass>

        {ocupado ? (
          <Glass raised style={{ borderRadius: 18, padding: 12 }}>
            <T size={13} weight="semibold">El agente está trabajando en este proyecto. Detenlo antes de eliminarlo.</T>
          </Glass>
        ) : null}

        {info && !github && seDeberiaSubir(info) ? (
          <Glass raised style={{ borderRadius: 18, padding: 12, gap: 8, borderColor: pal.error }}>
            <T size={13} weight="semibold">
              {info.repo === null
                ? 'Este proyecto nunca se subió a GitHub: si se borra de la papelera, se pierde.'
                : `Hay cambios sin subir${info.sinSubir ? ` (${info.sinSubir} ${info.sinSubir === 1 ? 'commit' : 'commits'})` : ''}${info.cambios ? `${info.sinSubir ? ' y' : ''} ${info.cambios} ${info.cambios === 1 ? 'archivo cambiado' : 'archivos cambiados'}` : ''}. Si se borra de la papelera, se pierden.`}
            </T>
            <View style={{ flexDirection: 'row' }}>
              <Pill small label={trabajo === 'Subiendo…' ? 'Subiendo…' : 'Subir primero'} disabled={!!trabajo} onPress={subirPrimero} />
            </View>
          </Glass>
        ) : null}

        {!github ? (
          <>
            <T size={12} tone="muted">{`Va a la papelera del Taller ${DIAS_PAPELERA} días: desde ahí se recupera (con sus conversaciones) o se borra para siempre.`}</T>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pill small label="Cancelar" onPress={() => router.back()} />
              <View style={{ flex: 1 }}>
                <Pill small danger label="Eliminar del teléfono" disabled={!info || ocupado || !!trabajo} onPress={eliminarDelTelefono} />
              </View>
            </View>
          </>
        ) : info && !repo ? (
          <Glass raised style={{ borderRadius: 18, padding: 12 }}>
            <T size={13}>Este proyecto no tiene repositorio en GitHub (no hay remoto «origin» de github.com). Usa «Eliminar del teléfono».</T>
          </Glass>
        ) : repo ? (
          <Glass raised style={{ borderRadius: 22, padding: 14, gap: 12 }}>
            <T size={13}>
              Esto borra <T size={13} weight="mono">{repo}</T> con sus incidencias, compilaciones y estrellas. <T size={13} weight="semibold">GitHub no deja deshacerlo.</T>
            </T>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Numero n={1} estado={estado(!!zip, true)} tam={24} />
              <View style={{ flex: 1, gap: 6 }}>
                <T size={13} weight="semibold">Copia de seguridad en .zip</T>
                {zip ? (
                  <T size={11} selectable style={{ fontFamily: fonts.mono }}>{zip}</T>
                ) : (
                  <>
                    <T size={12} tone="muted">{`Todo el código con su historia (ramas y etiquetas), en ${carpetaRespaldo(share)}. Las incidencias no entran.`}</T>
                    <View style={{ flexDirection: 'row' }}>
                      <Pill small primary label={trabajo === 'Copiando…' ? 'Copiando…' : 'Hacer la copia'} disabled={!!trabajo || ocupado} onPress={respaldar} />
                    </View>
                  </>
                )}
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 10, opacity: zip ? 1 : 0.45 }}>
              <Numero n={2} estado={estado(pasoNombre, !!zip)} tam={24} />
              <View style={{ flex: 1, gap: 6 }}>
                <T size={13} weight="semibold">Escribe el nombre exacto para confirmar</T>
                <T size={11} tone="muted" weight="mono">{repo}</T>
                <TextInput
                  value={escrito}
                  onChangeText={setEscrito}
                  editable={!!zip && !huella}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="dueño/nombre"
                  placeholderTextColor={pal.muted}
                  accessibilityLabel="Nombre del repositorio para confirmar"
                  style={{ borderWidth: 1, borderColor: pasoNombre ? pal.ink : pal.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, color: pal.text, fontFamily: fonts.mono }}
                />
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 10, opacity: pasoNombre ? 1 : 0.45 }}>
              <Numero n={3} estado={estado(huella, pasoNombre)} tam={24} />
              <View style={{ flex: 1, gap: 6 }}>
                <T size={13} weight="semibold">Confirma con tu huella o el PIN del teléfono</T>
                {huella ? null : (
                  <View style={{ flexDirection: 'row' }}>
                    <Pill small label="Confirmar" disabled={!pasoNombre || !!trabajo} onPress={confirmarHuella} />
                  </View>
                )}
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 10, opacity: huella ? 1 : 0.45 }}>
              <Numero n={4} estado={estado(espera === 0, huella)} tam={24} />
              <View style={{ flex: 1 }}>
                <T size={13} weight="semibold">{`Espera de ${ESPERA_GITHUB_S} s antes de poder borrar`}</T>
                <T size={12} tone="muted">Para pensarlo dos veces.</T>
              </View>
            </View>

            <View style={{ borderRadius: 14, borderWidth: 1, borderColor: pal.line, padding: 10, gap: 6 }}>
              <T size={12}>💡 ¿Prefieres algo reversible? Archivar lo deja en solo lectura y se puede reactivar.</T>
              <View style={{ flexDirection: 'row' }}>
                <Pill small label="Archivar en su lugar" disabled={!!trabajo || ocupado} onPress={archivar} />
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pill small label="Cancelar" onPress={() => router.back()} />
              <View style={{ flex: 1 }}>
                <Pill
                  small
                  danger
                  label={trabajo === 'Eliminando en GitHub…' ? 'Eliminando…' : huella && espera ? `Eliminar para siempre (${espera} s)` : 'Eliminar para siempre'}
                  disabled={!listo || ocupado || !!trabajo}
                  onPress={borrarEnGitHub}
                />
              </View>
            </View>
          </Glass>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
