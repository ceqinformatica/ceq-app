import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { codigoParaPegar, leerCodigoPegado } from '../lib/navegador';
import { espacio } from '../tema';
import { Boton, Campo, Mensaje, s } from './ui';

/**
 * Versión web: el enlace del correo se abrió en un navegador que no es el que lo pidió (Gmail tiene el suyo, y la app
 * de la pantalla de inicio no comparte nada con Safari). Se copia el código para pegarlo donde se pidió.
 */
export function CodigoParaCopiar({ code, flujo, para }: { code: string; flujo?: string | null; para: string }) {
  const [copiado, setCopiado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const codigo = codigoParaPegar(code, flujo);
  const copiar = () => Clipboard.setStringAsync(codigo).then(() => { setError(null); setCopiado(true); }, () => setError('No se pudo copiar. Mantené apretado el código para copiarlo.'));
  return (
    <View>
      <Text style={[s.cuerpo, { textAlign: 'center', marginBottom: espacio.l }]}>
        El correo abrió otro navegador. Copiá este código, volvé a donde pediste el correo y pegalo ahí.
      </Text>
      <Text selectable style={[s.fuerte, { textAlign: 'center', marginBottom: espacio.m }]}>{codigo}</Text>
      <Boton texto={copiado ? 'Código copiado' : 'Copiar código'} icono={copiado ? 'checkmark' : 'copy-outline'} onPress={copiar} />
      <Mensaje texto={error} />
      <Mensaje tipo="info" texto={`No se lo pases a nadie, ni al CEQ: sirve para ${para}. Si no lo pediste vos, no lo uses.`} />
    </View>
  );
}

/** Donde se pidió el correo: para pegar el código si el enlace se abrió en otro lado. */
export function PegarCodigo({ onCodigo }: { onCodigo: (code: string, flujo: string | null) => void }) {
  const [texto, setTexto] = useState('');
  const [error, setError] = useState<string | null>(null);
  const seguir = () => {
    const c = leerCodigoPegado(texto);
    if (!c) return setError('Ese no es el código. Copialo de la página que abre el correo.');
    setError(null);
    onCodigo(c.code, c.flujo);
  };
  return (
    <View style={{ marginTop: espacio.m }}>
      <Campo etiqueta="Si el correo te mostró un código, pegalo acá" value={texto} onChangeText={(t) => { setTexto(t); setError(null); }} autoCapitalize="none" autoCorrect={false} autoComplete="off" onSubmitEditing={seguir} />
      <Mensaje texto={error} />
      <Boton texto="Seguir" variante="secundario" deshabilitado={!texto.trim()} onPress={seguir} />
    </View>
  );
}
