import { Text, View } from 'react-native';
import { fondos, espacio } from '../../tema';
import { useTema } from '../../context/TemaProvider';
import { texto } from '../../tema';

/** El editor con vista previa solo funciona en la compu (en el navegador). En el celular se usa "Personalizar la app". */
export default function Editor() {
  useTema();
  return (
    <View style={{ flex: 1, backgroundColor: fondos.fondo, justifyContent: 'center', padding: espacio.xl }}>
      <Text style={texto.subtitulo}>El editor se abre desde la compu</Text>
      <Text style={texto.cuerpo}>Entrá desde el navegador de una compu o tablet grande para ver la vista previa. En el celular podés usar Personalizar la app.</Text>
    </View>
  );
}
