import { Button, Dialog, Input, useToast } from 'heroui-native';
import { useState } from 'react';
import { View } from 'react-native';
import { Item, PlasmaTag } from '@/components/list';
import { T } from '@/components/text';
import { errorSummary } from '@/lib/log';
import { useBoot } from '@/store/boot';

/** Crear, cambiar o quitar la contraseña de copia (duda 1-b). Solo se pide al restaurar. */
export function BackupPasswordDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { toast } = useToast();
  const { backupSet, setBackupPassword, clearBackupPassword } = useBoot();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const mismatch = pw2.length > 0 && pw !== pw2;
  const canSave = pw.length > 0 && pw === pw2 && !busy;

  const close = () => {
    setPw('');
    setPw2('');
    onOpenChange(false);
  };

  const run = async (op: () => Promise<void>, ok: string) => {
    setBusy(true);
    try {
      await op();
      toast.show({ variant: 'success', label: ok });
      close();
    } catch (e) {
      toast.show({ variant: 'danger', label: 'No se pudo guardar', description: errorSummary(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog isOpen={open} onOpenChange={(v) => (v ? onOpenChange(true) : close())}>
      <Dialog.Portal>
        <Dialog.Overlay />
        <Dialog.Content>
          <Dialog.Title>{backupSet ? 'Cambiar contraseña de copia' : 'Contraseña de copia'}</Dialog.Title>
          <Dialog.Description style={{ textAlign: 'justify' }}>
            Protege la clave de tus conversaciones dentro de la copia de seguridad de Android. Solo se pide al restaurar
            una copia en otro móvil o tras reinstalar.
          </Dialog.Description>
          <View style={{ gap: 10, marginTop: 12 }}>
            <Input
              placeholder="Contraseña de copia"
              value={pw}
              onChangeText={setPw}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Contraseña de copia"
            />
            <Input
              placeholder="Repite la contraseña"
              value={pw2}
              onChangeText={setPw2}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              onSubmitEditing={() => canSave && void run(() => setBackupPassword(pw), 'Contraseña de copia guardada')}
              accessibilityLabel="Repite la contraseña de copia"
            />
            {mismatch && (
              <T size={13} tone="error">
                Las contraseñas no coinciden.
              </T>
            )}
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
            {backupSet && (
              <Button variant="ghost" isDisabled={busy} onPress={() => void run(clearBackupPassword, 'Contraseña de copia quitada')}>
                <Button.Label>Quitar</Button.Label>
              </Button>
            )}
            <Button variant="ghost" onPress={close}>
              <Button.Label>Cancelar</Button.Label>
            </Button>
            <Button isDisabled={!canSave} onPress={() => void run(() => setBackupPassword(pw), 'Contraseña de copia guardada')}>
              <Button.Label>Guardar</Button.Label>
            </Button>
          </View>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog>
  );
}

/**
 * Fila «Contraseña de copia» que abre su cuadro directamente. Solo aparece si el teléfono admite la copia de Android.
 * Vive en «Privacidad de mi información» (antes estaba en Ajustes y la fila de Privacidad solo te mandaba allí).
 */
export function BackupPasswordItem({ first }: { first?: boolean }) {
  const supported = useBoot((s) => s.backupSupported);
  const set = useBoot((s) => s.backupSet);
  const [open, setOpen] = useState(false);
  if (!supported) return null;
  return (
    <>
      <Item
        first={first}
        icon="lock"
        title="Contraseña de copia"
        subtitle={set ? 'Activada · se pide solo al restaurar una copia' : 'Sin contraseña · la copia de Android no podrá leer tus conversaciones al restaurarla'}
        onPress={() => setOpen(true)}
        end={set ? <PlasmaTag>Activa</PlasmaTag> : undefined}
      />
      <BackupPasswordDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
