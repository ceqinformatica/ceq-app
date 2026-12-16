/**
 * Pregunta de confirmación con el estilo de la app (en lugar de la ventana
 * del sistema, que en Android y en el navegador se ve ajena). Es una
 * tarjeta centrada sobre un velo: cancela tocando afuera, con la cruz,
 * con "Cancelar" o con el botón Atrás de Android.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { Animated, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEntradaFlotante } from './movimiento';
import { Boton, s, type NombreIcono } from './ui';
import { colores, crearEstilos, espacio, fondos, fuentes, radio, sombras } from '../tema';

export function Confirmacion({ visible, titulo, detalle, textoBoton, icono, tono = 'normal', cargando, onConfirmar, onCancelar }: {
  visible: boolean;
  titulo: string;
  detalle?: string;
  textoBoton: string;
  icono?: NombreIcono;
  /** `peligro` pinta el botón y el ícono de rojo (borrar algo que no vuelve). */
  tono?: 'normal' | 'peligro';
  /** Mientras se hace la acción: el botón gira y no se puede cancelar. */
  cargando?: boolean;
  onConfirmar: () => void;
  onCancelar: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { montado, progreso } = useEntradaFlotante(visible);
  if (!montado) return null;
  const cancelar = () => {
    if (!cargando) onCancelar();
  };
  const peligro = tono === 'peligro';
  const opacidad = progreso.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });
  // Igual que las ventanas del CEQ: crece un poco y sube mientras aparece.
  const movimiento = [
    { translateY: progreso.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) },
    { scale: progreso.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) },
  ];
  return (
    <Modal
      visible
      transparent
      animationType="none"
      onRequestClose={cancelar}
      statusBarTranslucent
      navigationBarTranslucent
      supportedOrientations={['portrait', 'portrait-upside-down', 'landscape', 'landscape-left', 'landscape-right']}
    >
      <Animated.View style={[StyleSheet.absoluteFill, s.veloFondo, { opacity: opacidad }]}>
        {/* Solo para tocar afuera: el lector de pantalla y el teclado usan "Cancelar" y la cruz. */}
        <Pressable style={StyleSheet.absoluteFill} onPress={cancelar} accessible={false} tabIndex={-1} />
      </Animated.View>
      <View pointerEvents="box-none" style={[e.centro, { paddingTop: insets.top + espacio.l, paddingBottom: insets.bottom + espacio.l }]}>
        <Animated.View
          pointerEvents={visible ? 'auto' : 'none'}
          accessibilityViewIsModal
          role="dialog"
          aria-modal
          aria-label={titulo}
          style={[e.tarjeta, { width: Math.min(360, width - espacio.xl * 2), opacity: opacidad, transform: movimiento }]}
        >
          <Pressable onPress={cancelar} disabled={cargando} accessibilityRole="button" accessibilityLabel="Cerrar" hitSlop={10} style={({ pressed }) => [e.cerrar, (pressed || cargando) && { opacity: 0.4 }]}>
            <Ionicons name="close" size={18} color={colores.textoSuave} />
          </Pressable>
          {icono && (
            <View style={[e.burbuja, { backgroundColor: peligro ? fondos.rojoFondo : fondos.tarjeta }]}>
              <Ionicons name={icono} size={28} color={peligro ? colores.rojo : colores.marino} />
            </View>
          )}
          <Text style={e.titulo} accessibilityRole="header">{titulo}</Text>
          {detalle ? <Text style={e.detalle}>{detalle}</Text> : null}
          <View style={e.botones}>
            <Boton texto={textoBoton} variante={peligro ? 'peligro' : 'primario'} cargando={cargando} onPress={onConfirmar} />
            <Boton texto="Cancelar" variante="fantasma" deshabilitado={cargando} onPress={cancelar} />
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const e = crearEstilos(() => ({
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: espacio.xl },
  tarjeta: {
    backgroundColor: fondos.superficieBlanca, borderRadius: radio.xl + 4, paddingHorizontal: espacio.xl, paddingTop: espacio.xl + espacio.s,
    paddingBottom: espacio.l, alignItems: 'center', ...sombras.fuerte,
  },
  cerrar: {
    position: 'absolute', top: espacio.m, right: espacio.m, zIndex: 2, width: 30, height: 30, borderRadius: 15,
    backgroundColor: fondos.relleno, alignItems: 'center', justifyContent: 'center',
  },
  burbuja: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', marginBottom: espacio.l },
  titulo: { fontFamily: fuentes.bold, fontSize: 20, lineHeight: 26, letterSpacing: -0.35, color: colores.texto, textAlign: 'center', paddingHorizontal: espacio.l },
  detalle: { fontFamily: fuentes.regular, fontSize: 15, lineHeight: 21, letterSpacing: -0.1, color: colores.textoSuave, textAlign: 'center', marginTop: espacio.s },
  botones: { alignSelf: 'stretch', gap: espacio.xs, marginTop: espacio.xl },
}));
