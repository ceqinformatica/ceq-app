import { Text, View } from 'react-native';
import { BotonIcono, Boton, Insignia, Tarjeta, s } from './ui';
import { TEXTO_MODALIDAD, type TutoriaPublica } from '../lib/tutorias';
import { haceCuanto } from '../lib/hace-cuanto';
import { colores, crearEstilos, espacio, fondos } from '../tema';

/**
 * Una publicación de tutorías: nombre, materias, modalidad, descripción y las tres acciones
 * (WhatsApp, compartir y los tres puntos con el resto). En la propia no hay WhatsApp.
 */
export function TarjetaTutoria({ tutoria, onWhatsApp, onCompartir, onMas, estado }: {
  tutoria: TutoriaPublica;
  onWhatsApp: () => void;
  /** Sin estas dos, no hay nada para compartir ni para hacer (publicación que nadie ve o que sacó el CEQ). */
  onCompartir?: () => void;
  onMas?: () => void;
  /** Cartel de estado (solo en la publicación propia). */
  estado?: { texto: string; tono: 'ok' | 'aviso' | 'error' };
}) {
  const colorEstado = estado?.tono === 'ok' ? colores.verde : estado?.tono === 'error' ? colores.rojo : colores.amarillo;
  const fondoEstado = estado?.tono === 'ok' ? fondos.verdeFondo : estado?.tono === 'error' ? fondos.rojoFondo : fondos.amarilloFondo;
  return (
    <Tarjeta estilo={{ marginBottom: espacio.m }}>
      <View style={est.cabecera}>
        <View style={{ flex: 1 }}>
          <Text style={[s.filaTitulo, { fontSize: 17, color: colores.marino }]} accessibilityRole="header">{tutoria.nombre}</Text>
          <Text style={s.filaDetalle}>{TEXTO_MODALIDAD[tutoria.modalidad]} - {haceCuanto(tutoria.created_at)}</Text>
        </View>
        {tutoria.es_mia && !estado ? <Insignia texto="Tuya" icono="person-outline" /> : null}
        {estado ? <Insignia texto={estado.texto} color={colorEstado} fondo={fondoEstado} /> : null}
      </View>
      <View style={est.materias}>
        {tutoria.materias.map((m) => <Insignia key={m} texto={m} icono="book-outline" />)}
      </View>
      {tutoria.descripcion ? <Text style={[s.cuerpo, { marginTop: espacio.s }]}>{tutoria.descripcion}</Text> : null}
      {!tutoria.es_mia || onCompartir || onMas ? <View style={est.acciones}>
        {!tutoria.es_mia ? <Boton texto="WhatsApp" etiquetaLector={`Escribirle por WhatsApp a ${tutoria.nombre}`} icono="logo-whatsapp" compacto onPress={onWhatsApp} estilo={{ flex: 1 }} /> : <View style={{ flex: 1 }} />}
        {onCompartir ? <BotonIcono icono="share-social-outline" etiqueta={`Compartir la publicación de ${tutoria.nombre}`} onPress={onCompartir} /> : null}
        {onMas ? <BotonIcono icono="ellipsis-vertical" etiqueta={`Más opciones de ${tutoria.nombre}`} onPress={onMas} /> : null}
      </View> : null}
    </Tarjeta>
  );
}

const est = crearEstilos(() => ({
  cabecera: { flexDirection: 'row', alignItems: 'flex-start', gap: espacio.s, marginBottom: espacio.s },
  materias: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  acciones: { flexDirection: 'row', alignItems: 'center', gap: espacio.s, marginTop: espacio.m, paddingTop: espacio.m, borderTopWidth: 1, borderTopColor: colores.lineaSuave },
}));
