/** Un toque corto al enviar o al aprobar: se nota que se registró sin mirar. */
import { Platform, Vibration } from 'react-native';

export const tapFeedback = (): void => {
  if (Platform.OS === 'android') Vibration.vibrate(12);
};
