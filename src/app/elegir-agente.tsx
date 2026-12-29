/** «Elegir agente»: guía de instalación única para los agentes del Taller (F5 del plan de metodología). */
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Group, Item, SectionLabel } from '@/components/list';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { installCli } from '@/data/agent-clis';
import { dshInstallScript } from '@/lib/dsh';
import { GUIDES, STEP_LABEL, guideOf, type GuideId, type StepId } from '@/lib/elegir-agente';
import { runJob } from '@/lib/linux-job';
import { useSettings } from '@/store/settings';

export default function ElegirAgente() {
  const current = useSettings((s) => s.workshop.agent) ?? 'claude';
  const [picked, setPicked] = useState<GuideId>(current);
  const [busy, setBusy] = useState(false);
  const guide = guideOf(picked);

  const install = async () => {
    if (guide.id !== 'codex' && guide.id !== 'opencode' && guide.id !== 'agy' && guide.id !== 'dsh') {
      // Claude Code se instala al iniciar sesión.
      router.push('/inicio-sesion');
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      const { code, output } = await runJob(guide.id === 'dsh' ? dshInstallScript() : installCli(guide.id), false, `Instalando ${guide.label}…`);
      Alert.alert(code === 0 ? 'Listo' : 'No se pudo instalar', code === 0 ? `${guide.label} quedó instalado.` : output.split('\n').slice(-6).join(' ').slice(0, 200));
    } catch (e) {
      Alert.alert('No se pudo instalar', e instanceof Error ? e.message : 'Inténtalo otra vez.');
    } finally {
      setBusy(false);
    }
  };

  const act = (step: StepId) => {
    if (step === 'install') return void install();
    if (step === 'login') return router.push(guide.id === 'cloud' || guide.id === 'openrouter' ? '/cloud' : '/inicio-sesion');
    if (step === 'method') return router.push('/metodologia');
    if (guide.id === 'openrouter') {
      useSettings.getState().setWorkshop({ agent: 'cloud', cloudProvider: 'openrouter' });
    } else {
      useSettings.getState().setWorkshop({ agent: guide.id });
    }
    router.push('/taller');
  };

  return (
    <Screen>
      <BackHeader title="Elegir agente" subtitle="Qué hace cada uno y qué falta para usarlo" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
        <SectionLabel>Agentes</SectionLabel>
        <Group>
          {GUIDES.map((g, i) => (
            <Item
              key={g.id}
              first={i === 0}
              icon="chip"
              title={`${g.emoji} ${g.label}${g.id === current ? ' · en uso' : ''}`}
              subtitle={g.what}
              onPress={() => setPicked(g.id)}
              end={picked === g.id ? <T size={12}>Elegido</T> : undefined}
            />
          ))}
        </Group>
        <Glass raised style={{ borderRadius: 20, padding: 14, gap: 8 }}>
          <T weight="semibold">{`${guide.emoji} ${guide.label}`}</T>
          <T size={13}>{`Hace falta: ${guide.needs}`}</T>
          <T size={13} tone="muted">{guide.free ?? 'No tiene una vía gratuita propia: usa tu cuenta.'}</T>
          {guide.steps.map((s, i) => (
            <View key={s} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <T size={13} style={{ flex: 1 }}>{`${i + 1}. ${STEP_LABEL[s]}`}</T>
              <Pill small label={s === 'install' && busy ? 'Instalando…' : s === 'use' ? 'Elegir' : 'Abrir'} onPress={() => act(s)} />
            </View>
          ))}
        </Glass>
        <T size={12} tone="muted">
          Los modelos gratis son más débiles y sus cupos cambian sin aviso; con ellos, tu código pasa por el proveedor del modelo. Ninguna de estas pantallas cambia nada hasta que tocas un paso.
        </T>
      </ScrollView>
    </Screen>
  );
}
