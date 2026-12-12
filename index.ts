import { Platform } from 'react-native';
import 'expo-router/entry';

// El widget de la pantalla de inicio (solo Android) lo dibuja Android sin abrir la app:
// la tarea tiene que estar registrada desde el arranque.
if (Platform.OS === 'android') {
  require('./src/widget/tarea').registrarTareaDelWidget();
}
