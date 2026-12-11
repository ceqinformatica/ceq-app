import { Alert, Platform } from 'react-native';

/** Pide confirmación antes de una acción que no se puede deshacer fácil. Cancelar no hace nada. */
export function confirmarAccion(titulo: string, detalle: string, textoBoton: string, alConfirmar: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(`${titulo}\n\n${detalle}`)) alConfirmar();
    return;
  }
  Alert.alert(titulo, detalle, [
    { text: 'Cancelar', style: 'cancel' },
    { text: textoBoton, style: 'destructive', onPress: alConfirmar },
  ]);
}
