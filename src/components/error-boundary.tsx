/** Recuadro de error (P116): si una parte de la pantalla falla al dibujarse, se muestra qué pasó y un botón para salir, en vez de cerrar la app. */
import { Component, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { T } from './text';

interface Props {
  children: ReactNode;
  /** Qué se estaba haciendo, para el mensaje («el modo estudio»). */
  donde: string;
  onClose?: () => void;
}

export class ErrorBoundary extends Component<Props, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.warn(`[ErrorBoundary] ${this.props.donde}: ${error.message}\n${error.stack ?? ''}`);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <View style={{ gap: 10, padding: 16 }} accessibilityRole="alert">
        <T weight="bold" size={16}>{`No pude abrir ${this.props.donde}`}</T>
        <T tone="muted" size={13}>Ocurrió un error al dibujar esta pantalla. La app sigue abierta; puedes volver y probar otra vez.</T>
        <T tone="muted" size={11} weight="mono" selectable>{error.message}</T>
        {this.props.onClose ? (
          <Pressable onPress={this.props.onClose} accessibilityRole="button" style={{ minHeight: 48, justifyContent: 'center' }}>
            <T weight="semibold">Volver</T>
          </Pressable>
        ) : null}
      </View>
    );
  }
}
