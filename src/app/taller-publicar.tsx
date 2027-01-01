/**
 * P058 C: publicar un proyecto del Taller en la web con GitHub Pages, en pasos numerados (estilo de las lecciones): subido a GitHub →
 * público (Pages gratis lo exige; se pide confirmar) → carpeta de la web → publicar y esperar → en línea, con su dirección.
 */
import { hasAllFilesAccess } from '@pyrohorns/llama';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, Share, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Numero } from '@/components/pasos';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { Spinner } from '@/components/spinner';
import { T } from '@/components/text';
import { runJob } from '@/lib/linux-job';
import { publishScript } from '@/lib/projects';
import {
  carpetaSugerida,
  estadoDeLinea,
  hacerPublicoScript,
  infoPagesScript,
  leerError,
  leerInfoPages,
  leerUrl,
  publicarScript,
  type CarpetaWeb,
  type EstadoPublicacion,
  type InfoPages,
} from '@/lib/publicar-web';
import { useSettings } from '@/store/settings';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';

const ultimas = (s: string) => s.split('\n').filter(Boolean).slice(-4).join('\n');
type Estado = 'hecho' | 'actual' | 'pendiente';

function Paso({ n, estado, titulo, children }: { n: number; estado: Estado; titulo: string; children?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10, opacity: estado === 'pendiente' ? 0.5 : 1 }}>
      <Numero n={n} estado={estado} tam={24} />
      <View style={{ flex: 1, gap: 6 }}>
        <T size={13} weight="semibold">{titulo}</T>
        {children}
      </View>
    </View>
  );
}

export default function TallerPublicar() {
  const pal = usePalette();
  const { path = '', name = '' } = useLocalSearchParams<{ path?: string; name?: string }>();
  const share = useSettings((s) => s.modelAccess) === 'all' && hasAllFilesAccess();
  const [info, setInfo] = useState<InfoPages | null | undefined>(undefined);
  const [trabajo, setTrabajo] = useState<string | null>(null);
  const [carpeta, setCarpeta] = useState<CarpetaWeb | null>(null);
  const [estado, setEstado] = useState<EstadoPublicacion | null>(null);
  const [url, setUrl] = useState<string | null>(null);

  const leer = () => {
    setInfo(undefined);
    void runJob(infoPagesScript(path), share, 'Revisando el proyecto…')
      .then(({ output }) => {
        const i = leerInfoPages(output);
        setInfo(i);
        if (i) {
          setCarpeta((c) => c ?? i.carpeta ?? carpetaSugerida(i));
          if (i.url) setUrl(i.url);
        }
      })
      .catch(() => setInfo(null));
  };
  useEffect(leer, [path]); // eslint-disable-line react-hooks/exhaustive-deps

  const conTrabajo = async (t: string, f: () => Promise<void>) => {
    if (trabajo) return;
    setTrabajo(t);
    try {
      await f();
    } catch (e) {
      Alert.alert('No se pudo', e instanceof Error ? e.message : 'Inténtalo otra vez.');
    } finally {
      setTrabajo(null);
    }
  };

  const subir = () =>
    conTrabajo('subir', async () => {
      const { code, output } = await runJob(publishScript(path, name), share, `Subiendo ${name}…`);
      if (code !== 0) Alert.alert('No se pudo subir', ultimas(output));
      leer();
    });

  const hacerPublico = () =>
    Alert.alert('¿Hacer público el repositorio?', `GitHub Pages gratis solo publica repositorios públicos: todo el código y su historia de «${info?.repo}» quedarán a la vista de cualquiera. Revisa que no tenga claves ni datos personales.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Hacerlo público',
        style: 'destructive',
        onPress: () =>
          void conTrabajo('publico', async () => {
            const { code, output } = await runJob(hacerPublicoScript(info!.repo!), share, 'Cambiando la visibilidad…');
            if (code !== 0) Alert.alert('No se pudo', ultimas(output));
            leer();
          }),
      },
    ]);

  const publicar = () =>
    conTrabajo('publicar', async () => {
      if (!info?.repo || !carpeta) return;
      setEstado('esperando');
      const { code, output } = await runJob(publicarScript(info.repo, info.rama, carpeta), share, `Publicando ${name}…`, (linea) => {
        const e = estadoDeLinea(linea);
        if (e) setEstado(e);
      });
      const u = leerUrl(output);
      if (u) setUrl(u);
      if (code !== 0) {
        setEstado('fallo');
        return Alert.alert('No se pudo publicar', ultimas(output));
      }
      const err = leerError(output);
      if (err) {
        setEstado('fallo');
        Alert.alert('GitHub no pudo publicarla', err);
      } else if (/BUILD=built/.test(output)) setEstado('publicada');
    });

  const subido = !!info?.repo && info.pendientes === 0;
  const publico = !!info && !info.privado;
  const listo = subido && publico && !!carpeta;
  const enLinea = estado === 'publicada' || (!!url && estado === null);

  return (
    <Screen>
      <BackHeader title="Publicar en la web" subtitle={name} />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 48 }}>
        {url ? (
          <Glass raised fire={enLinea} style={{ borderRadius: 22, padding: 14, gap: 8 }}>
            <T weight="semibold">{enLinea ? '🟢 En línea' : '🌐 Su dirección'}</T>
            <T size={13} selectable style={{ fontFamily: fonts.mono, color: pal.ink }}>{url}</T>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Pill small primary label="Abrir" onPress={() => void Linking.openURL(url)} />
              <Pill small label="Copiar" onPress={() => void Clipboard.setStringAsync(url).then(() => Alert.notice('Copiado', url))} />
              <Pill small label="Compartir" onPress={() => void Share.share({ message: url })} />
            </View>
            <T size={11} tone="muted">Desde ahora, cada «Subir a GitHub» se vuelve a publicar solo (tarda alrededor de un minuto).</T>
          </Glass>
        ) : null}

        <Glass raised style={{ borderRadius: 22, padding: 14, gap: 14 }}>
          {info === undefined ? (
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <Spinner />
              <T size={13} tone="muted">Revisando el proyecto…</T>
            </View>
          ) : info === null ? (
            <T size={13} tone="muted">No se pudo revisar el proyecto (¿está instalado Debian?).</T>
          ) : (
            <>
              <Paso n={1} estado={subido ? 'hecho' : 'actual'} titulo={info.repo ? (subido ? `Subido a GitHub (${info.repo})` : 'Hay cambios sin subir') : 'Subirlo a GitHub'}>
                {subido ? null : (
                  <>
                    <T size={12} tone="muted">{info.repo ? `${info.pendientes} ${info.pendientes === 1 ? 'cambio' : 'cambios'} sin subir: se publicaría la versión vieja.` : 'Se crea su repositorio en tu cuenta y se sube.'}</T>
                    <View style={{ flexDirection: 'row' }}>
                      <Pill small primary label={trabajo === 'subir' ? 'Subiendo…' : 'Subir ahora'} disabled={!!trabajo} onPress={subir} />
                    </View>
                  </>
                )}
              </Paso>

              <Paso n={2} estado={publico ? 'hecho' : subido ? 'actual' : 'pendiente'} titulo={publico ? 'Repositorio público' : 'Hacer público el repositorio'}>
                {!publico && info.repo ? (
                  <>
                    <T size={12} tone="muted">GitHub Pages gratis solo publica repositorios públicos.</T>
                    <View style={{ flexDirection: 'row' }}>
                      <Pill small label={trabajo === 'publico' ? 'Cambiando…' : 'Hacerlo público…'} disabled={!subido || !!trabajo} onPress={hacerPublico} />
                    </View>
                  </>
                ) : null}
              </Paso>

              <Paso n={3} estado={carpeta ? 'hecho' : publico ? 'actual' : 'pendiente'} titulo="Dónde está la web">
                {info.raiz || info.docs ? (
                  <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                    {(['/', '/docs'] as CarpetaWeb[]).map((c) => {
                      const hay = c === '/' ? info.raiz : info.docs;
                      return (
                        <Pressable hitSlop={8} key={c} disabled={!hay} onPress={() => setCarpeta(c)} accessibilityRole="button" accessibilityState={{ selected: carpeta === c, disabled: !hay }} style={{ borderRadius: 999, borderWidth: 1, borderColor: carpeta === c ? pal.ink : pal.line, backgroundColor: carpeta === c ? pal.surface2 : 'transparent', paddingHorizontal: 11, paddingVertical: 6, opacity: hay ? 1 : 0.4 }}>
                          <T size={12} weight={carpeta === c ? 'semibold' : 'regular'}>{c === '/' ? 'La raíz (index.html)' : 'docs/ (docs/index.html)'}</T>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : (
                  <T size={12} tone="muted">No hay index.html en la raíz ni en docs/. Pídele al agente del proyecto que deje la web lista en docs/ (con su index.html), súbela y vuelve aquí.</T>
                )}
              </Paso>

              <Paso n={4} estado={enLinea ? 'hecho' : listo ? 'actual' : 'pendiente'} titulo={estado === 'publicando' || estado === 'esperando' ? 'GitHub está publicando… (≈ 1 min)' : estado === 'fallo' ? 'No se pudo publicar' : enLinea ? 'Publicada' : 'Publicar'}>
                {estado === 'publicando' || estado === 'esperando' ? (
                  <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                    <Spinner />
                    <T size={12} tone="muted">Puedes salir de esta pantalla: sigue en segundo plano.</T>
                  </View>
                ) : (
                  <View style={{ flexDirection: 'row' }}>
                    <Pill small primary label={url ? 'Publicar de nuevo' : 'Publicar'} disabled={!listo || !!trabajo} onPress={publicar} />
                  </View>
                )}
              </Paso>
            </>
          )}
        </Glass>
        <View style={{ flexDirection: 'row' }}>
          <Pill small label="↻ Revisar de nuevo" disabled={!!trabajo} onPress={leer} />
        </View>
      </ScrollView>
    </Screen>
  );
}
