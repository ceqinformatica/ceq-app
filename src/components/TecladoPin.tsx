import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { PIN_MAX, PIN_MIN } from '../lib/pin';
import { colores, crearEstilos, espacio, fondos, fuentes } from '../tema';

/**
 * Teclado numérico para el PIN de la app.
 *
 * - Con `largo` (PIN ya creado, o confirmación): al completar los números se
 *   envía solo.
 * - Sin `largo` (PIN nuevo): se escriben de PIN_MIN a PIN_MAX números y se
 *   confirma con la tecla ✓.
 * `sobreMarca` lo pinta en blanco para la pantalla de bloqueo (fondo celeste).
 */
export function TecladoPin({ largo, onCompleto, sobreMarca, deshabilitado, teclaExtra, reinicio }: {
  largo?: number | null;
  onCompleto: (pin: string) => void;
  sobreMarca?: boolean;
  deshabilitado?: boolean;
  /** Tecla de abajo a la izquierda (por ejemplo, usar la huella). */
  teclaExtra?: { icono: 'finger-print' | 'scan-outline' | 'lock-closed-outline'; etiqueta: string; onPress: () => void };
  /** Cambiarlo borra lo escrito (después de un intento). */
  reinicio?: unknown;
}) {
  const [pin, setPin] = useState('');
  useEffect(() => setPin(''), [reinicio]);

  const tinta = sobreMarca ? '#FFFFFF' : colores.marino;
  const maximo = largo ?? PIN_MAX;
  const puntos = largo ?? Math.max(PIN_MIN, pin.length);

  // Con el updater no se pierden dígitos al tocar rápido; al completar se envía una sola vez.
  const tocar = (d: string) => {
    if (deshabilitado) return;
    setPin((p) => (p.length >= maximo ? p : p + d));
  };
  const enviado = useRef<string | null>(null);
  useEffect(() => {
    if (largo && pin.length === largo && enviado.current !== pin) {
      enviado.current = pin;
      onCompleto(pin);
    }
    if (pin.length < (largo ?? 0)) enviado.current = null;
  }, [pin, largo, onCompleto]);
  const borrar = () => setPin((p) => p.slice(0, -1));
  const confirmar = () => {
    if (!deshabilitado && pin.length >= PIN_MIN) onCompleto(pin);
  };

  const tecla = (contenido: ReactNode, etiqueta: string, onPress: () => void, inactiva = false) => (
    <Pressable
      key={etiqueta}
      onPress={onPress}
      disabled={deshabilitado || inactiva}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      style={({ pressed }) => [
        s.tecla,
        sobreMarca ? s.teclaMarca : s.teclaNormal,
        pressed && (sobreMarca ? s.teclaMarcaPresionada : s.teclaNormalPresionada),
        (deshabilitado || inactiva) && { opacity: 0.4 },
      ]}
    >
      {contenido}
    </Pressable>
  );
  const numero = (d: string) => tecla(<Text style={[s.numero, { color: tinta }]}>{d}</Text>, d, () => tocar(d));
  const hueco = (k: string) => <View key={k} style={s.tecla} />;

  return (
    <View style={{ alignItems: 'center' }}>
      <View
        style={s.puntos}
        accessible
        accessibilityRole="text"
        accessibilityLabel={`${pin.length} de ${largo ?? `${PIN_MIN} a ${PIN_MAX}`} números escritos`}
      >
        {Array.from({ length: puntos }, (_, i) => (
          <View key={i} style={[s.punto, { borderColor: tinta }, i < pin.length && { backgroundColor: tinta }]} />
        ))}
      </View>
      {[['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9']].map((fila) => (
        <View key={fila[0]} style={s.fila}>{fila.map(numero)}</View>
      ))}
      <View style={s.fila}>
        {largo
          ? teclaExtra
            ? tecla(<Ionicons name={teclaExtra.icono} size={30} color={tinta} />, teclaExtra.etiqueta, teclaExtra.onPress)
            : hueco('extra')
          : tecla(<Ionicons name="checkmark" size={30} color={tinta} />, 'Listo', confirmar, pin.length < PIN_MIN)}
        {numero('0')}
        {tecla(<Ionicons name="backspace-outline" size={26} color={tinta} />, 'Borrar', borrar, pin.length === 0)}
      </View>
    </View>
  );
}

const s = crearEstilos(() => ({
  puntos: { flexDirection: 'row', gap: espacio.m, height: 20, alignItems: 'center', marginBottom: espacio.xl },
  punto: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5 },
  fila: { flexDirection: 'row', gap: espacio.l, marginBottom: espacio.m },
  tecla: { width: 76, height: 64, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  teclaMarca: { backgroundColor: 'rgba(255,255,255,0.12)' },
  teclaMarcaPresionada: { backgroundColor: 'rgba(255,255,255,0.28)' },
  teclaNormal: { backgroundColor: fondos.superficieBlanca, borderWidth: 1, borderColor: colores.lineaSuave },
  teclaNormalPresionada: { backgroundColor: fondos.franja },
  numero: { fontFamily: fuentes.semibold, fontSize: 28 },
}));
