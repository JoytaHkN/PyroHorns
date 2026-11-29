// La app (expo-router) y, aparte, la pantalla transparente del orbe fuera de la app (P40).
import 'expo-router/entry';
import { AppRegistry } from 'react-native';
import { AssistantRoot } from './src/assistant-root';

AppRegistry.registerComponent('PyroHornsAssistant', () => AssistantRoot);
