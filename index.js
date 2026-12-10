// Primero: sin esto la versión web y de escritorio no arranca.
import './src/lib/web-compat';
// La app (expo-router) y, aparte, la pantalla transparente del orbe fuera de la app (P40).
import 'expo-router/entry';
import { AppRegistry } from 'react-native';
import { AssistantRoot } from './src/assistant-root';

AppRegistry.registerComponent('PyroHornsAssistant', () => AssistantRoot);
