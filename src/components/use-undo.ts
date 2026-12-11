import { useToast } from 'heroui-native';

/** Se borra sin preguntar, pero con vuelta atrás (elegido por el usuario el 2026-12-11). */
export function useUndo(): (label: string, restore: () => void) => void {
  const { toast } = useToast();
  return (label, restore) =>
    void toast.show({
      label,
      actionLabel: 'Deshacer',
      duration: 7000,
      onActionPress: ({ hide }) => {
        restore();
        hide();
      },
    });
}
