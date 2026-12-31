import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Animated, Modal, Pressable, Text, View } from 'react-native';
import { useTema } from '../context/TemaProvider';
import { PASOS_TUTORIAL, type MuestraTutorial } from '../lib/tutorial-diagrama';
import { colores, coloresEstado, crearEstilos, espacio, fondos, fuentes, radio, sombras } from '../tema';
import { Cambia } from './cambio';
import { estirarVentana, useEntradaFlotante } from './movimiento';
import { Boton } from './ui';

/**
 * Tutorial del diagrama: una ventanita flotante con pasos cortos. Se cierra
 * con la cruz, con "Saltar" o al terminar.
 */
export function TutorialDiagrama({ visible, onCerrar }: { visible: boolean; onCerrar: () => void }) {
  useTema();
  const [paso, setPaso] = useState(0);
  const { montado, progreso } = useEntradaFlotante(visible);
  useEffect(() => { if (visible) setPaso(0); }, [visible]);
  if (!montado) return null;

  const p = PASOS_TUTORIAL[paso] ?? PASOS_TUTORIAL[0];
  const ultimo = paso === PASOS_TUTORIAL.length - 1;
  const opacidad = progreso.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onCerrar} supportedOrientations={['portrait', 'landscape']}>
      <View style={est.pantalla} accessibilityViewIsModal>
        <Animated.View style={[est.velo, { opacity: opacidad }]} pointerEvents="none" />
        <Animated.View style={[est.tarjeta, { opacity: opacidad, transform: estirarVentana(progreso) }]}>
          <Pressable onPress={onCerrar} accessibilityRole="button" accessibilityLabel="Cerrar tutorial" hitSlop={10} style={({ pressed }) => [est.cruz, pressed && { opacity: 0.6 }]}>
            <Ionicons name="close" size={18} color={colores.textoSuave} />
          </Pressable>
          <Cambia clave={paso} justo estilo={{ alignItems: 'center', alignSelf: 'stretch' }}>
          <View style={est.icono}>
            <Ionicons name={p.icono} size={30} color={colores.marino} />
          </View>
          <Text style={est.titulo} accessibilityRole="header">{p.titulo}</Text>
          <Text style={est.texto} accessibilityLiveRegion="polite">{p.texto}</Text>
          {p.muestras && (
            <View style={est.muestras}>
              {p.muestras.map((m) => (
                <View key={m.tipo} style={est.muestra} accessible accessibilityLabel={m.texto}>
                  <Muestra tipo={m.tipo} />
                  <Text style={est.muestraTexto}>{m.texto}</Text>
                </View>
              ))}
            </View>
          )}
          </Cambia>
          <View style={est.puntos} accessibilityLabel={`Paso ${paso + 1} de ${PASOS_TUTORIAL.length}`}>
            {PASOS_TUTORIAL.map((x, i) => (
              <View key={x.id} style={[est.punto, i === paso && est.puntoActivo]} />
            ))}
          </View>
          <View style={est.botones}>
            {paso > 0 ? (
              <Boton texto="Anterior" variante="fantasma" compacto onPress={() => setPaso(paso - 1)} />
            ) : (
              <Boton texto="Saltar" variante="fantasma" compacto onPress={onCerrar} />
            )}
            <Boton texto={ultimo ? 'Listo' : 'Siguiente'} compacto onPress={() => (ultimo ? onCerrar() : setPaso(paso + 1))} estilo={{ flex: 1 }} />
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

/** Una caja chiquita con el mismo estilo que en el diagrama. */
function Muestra({ tipo }: { tipo: MuestraTutorial }) {
  const base = est.caja;
  const icono = { aprobada: 'checkmark', firmada: 'create-outline', cursando: 'time-outline', pendiente: 'lock-open-outline', recursar: 'refresh', bloqueada: 'lock-closed', optativa: 'bookmark' } as const;
  const estilo = {
    aprobada: { backgroundColor: fondos.celesteMarca },
    firmada: { backgroundColor: fondos.superficieBlanca, borderWidth: 3, borderColor: coloresEstado.firmada.borde },
    cursando: { backgroundColor: coloresEstado.cursando.fondo, borderWidth: 2.5, borderColor: coloresEstado.cursando.borde },
    pendiente: { backgroundColor: fondos.superficieBlanca, borderWidth: 2.5, borderColor: colores.marino, borderStyle: 'dashed' as const },
    // En el diagrama la caja queda como está y cambia el ícono.
    recursar: { backgroundColor: fondos.superficieBlanca, borderWidth: 2.5, borderColor: colores.marino, borderStyle: 'dashed' as const },
    bloqueada: { backgroundColor: fondos.grisFondo },
    optativa: { backgroundColor: fondos.optativaFondo, borderWidth: 2.5, borderColor: colores.optativa, borderStyle: 'dashed' as const },
  }[tipo];
  const color = tipo === 'aprobada' ? colores.blanco : tipo === 'bloqueada' ? colores.textoTenue : tipo === 'optativa' ? colores.optativa : colores.marino;
  return (
    <View style={[base, estilo]}>
      <Ionicons name={icono[tipo]} size={14} color={color} />
    </View>
  );
}

const est = crearEstilos(() => ({
  muestras: { alignSelf: 'stretch', gap: 6, marginTop: espacio.m },
  muestra: { flexDirection: 'row', alignItems: 'center', gap: espacio.m },
  muestraTexto: { fontFamily: fuentes.medium, fontSize: 14, color: colores.texto },
  caja: { width: 44, height: 26, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  pantalla: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: espacio.xl },
  velo: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: 'rgba(6, 22, 34, 0.55)' },
  tarjeta: { width: '100%', maxWidth: 380, backgroundColor: fondos.superficieBlanca, borderRadius: radio.xl + 4, padding: espacio.xl, alignItems: 'center', ...sombras.media },
  cruz: { position: 'absolute', top: espacio.m, right: espacio.m, width: 32, height: 32, borderRadius: 16, backgroundColor: fondos.relleno, alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  icono: { width: 64, height: 64, borderRadius: 32, backgroundColor: fondos.tarjeta, alignItems: 'center', justifyContent: 'center', marginTop: espacio.s, marginBottom: espacio.l },
  titulo: { fontFamily: fuentes.bold, fontSize: 20, lineHeight: 25, color: colores.texto, textAlign: 'center', marginBottom: espacio.s },
  texto: { fontFamily: fuentes.regular, fontSize: 15, lineHeight: 22, color: colores.textoSuave, textAlign: 'center' },
  puntos: { flexDirection: 'row', gap: 6, marginVertical: espacio.l },
  punto: { width: 7, height: 7, borderRadius: 4, backgroundColor: colores.linea },
  puntoActivo: { width: 20, backgroundColor: colores.marino },
  botones: { flexDirection: 'row', gap: espacio.s, alignSelf: 'stretch', alignItems: 'center' },
}));
