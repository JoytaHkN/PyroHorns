/** Copia de seguridad, restaurar, CSV y copia diaria de Finanzas. */
import { Directory, File } from 'expo-file-system';
import { View } from 'react-native';
import { Alert } from '@/components/dialog';
import { SectionLabel } from '@/components/list';
import { Chip, Pill } from '@/components/premium';
import { T } from '@/components/text';
import { errorSummary } from '@/lib/log';
import { pickDocuments } from '@/lib/pick';
import { BACKUP_FILE, parseBackup, summary, toBackup, toCsv } from '@/lib/respaldo';
import { runAutoBackup, writeInFolder } from '@/lib/respaldo-auto';
import { useChat } from '@/store/chat';
import { useFinanzas } from '@/store/finanzas';

const fail = (e: unknown) => {
  if (!/cancel/i.test(String(e))) Alert.alert('No se pudo', e instanceof Error ? e.message : errorSummary(e));
};

export function Respaldo() {
  const f = useFinanzas();
  const records = useChat((s) => s.money);

  const save = async () => {
    try {
      const folder = await Directory.pickDirectoryAsync();
      await writeInFolder(folder.uri, BACKUP_FILE, toBackup(records, f.customCategories));
      Alert.alert('Copia guardada', `«${BACKUP_FILE}» en «${folder.name}». Contiene tus cuentas y movimientos sin cifrar: guárdala en un lugar tuyo.`);
    } catch (e) {
      fail(e);
    }
  };
  const csv = async () => {
    try {
      const folder = await Directory.pickDirectoryAsync();
      const name = `PyroHorns finanzas ${new Date().toISOString().slice(0, 10)}.csv`;
      await writeInFolder(folder.uri, name, toCsv(records), 'text/csv');
      Alert.alert('Exportado', `«${name}» en «${folder.name}». Ábrelo con una planilla.`);
    } catch (e) {
      fail(e);
    }
  };
  const restore = async () => {
    try {
      const [doc] = await pickDocuments({ types: ['application/json', 'text/plain', '*/*'] });
      if (!doc) return;
      const backup = parseBackup(await new File(doc.uri).text());
      if (!backup) return Alert.alert('Ese archivo no sirve', 'No es una copia de Finanzas de PyroHorns, o está dañado.');
      const s = summary(backup);
      Alert.alert('¿Restaurar esta copia?', `${s.accounts} cuentas, ${s.entries} movimientos y ${s.loans} préstamos${backup.at ? `, del ${new Date(backup.at).toLocaleDateString('es-CL')}` : ''}.\n\nReemplaza todo lo que tienes ahora en Finanzas.`, [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Restaurar',
          style: 'destructive',
          onPress: () => {
            const chat = useChat.getState();
            for (const r of chat.money) chat.removeMoney(r.id);
            for (const r of backup.records) chat.saveMoney(r);
            if (backup.categories) f.set({ customCategories: backup.categories });
            Alert.alert('Listo', 'Tu Finanzas quedó como en la copia.');
          },
        },
      ]);
    } catch (e) {
      fail(e);
    }
  };
  const chooseFolder = async () => {
    try {
      const folder = await Directory.pickDirectoryAsync();
      f.set({ backupFolder: folder.uri, autoBackup: true, lastBackup: '' });
      await runAutoBackup();
      Alert.alert('Copia diaria activada', `Una vez al día se guarda «${BACKUP_FILE}» en «${folder.name}», y se queda ahí aunque desinstales la app.`);
    } catch (e) {
      fail(e);
    }
  };

  return (
    <View style={{ gap: 10 }}>
      <SectionLabel>Tus datos</SectionLabel>
      <T size={12} tone="muted">Todo queda en el teléfono, cifrado. Las copias que guardas aquí van sin cifrar a la carpeta que elijas.</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Pill label="Guardar copia" onPress={() => void save()} />
        <Pill label="Restaurar" onPress={() => void restore()} />
        <Pill label="Exportar CSV" onPress={() => void csv()} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <Chip label={f.autoBackup ? '✓ Copia diaria activada' : 'Activar copia diaria'} soft={!f.autoBackup} onPress={() => (f.autoBackup ? f.set({ autoBackup: false }) : void chooseFolder())} />
        {f.autoBackup ? <Chip label="Cambiar carpeta" soft onPress={() => void chooseFolder()} /> : null}
      </View>
      {f.autoBackup && f.lastBackup ? <T size={11} tone="muted">{`Última copia: ${f.lastBackup}`}</T> : null}
    </View>
  );
}
