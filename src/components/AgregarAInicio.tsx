import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { INSTALACION } from '../lib/app-web';
import { colores, crearEstilos, espacio, fondos, fuentes } from '../tema';
import { Boton, Hoja, Mensaje, s, type NombreIcono } from './ui';

const PASOS: { icono: NombreIcono; texto: string }[] = [
  { icono: 'share-outline', texto: 'Tocá Compartir en la barra de Safari. Si no lo ves, tocá primero los tres puntos.' },
  { icono: 'add-outline', texto: 'Bajá, o tocá "Más", y elegí "Agregar a inicio".' },
  { icono: 'checkmark', texto: 'Tocá "Agregar". Portal FCQ queda con tus otras apps.' },
];

/** Solo en un iPhone y si todavía no se abrió desde el ícono. */
export const sePuedeAgregar = () => INSTALACION.iphone && !INSTALACION.enInicio && !INSTALACION.dentroDe;

/** Cómo dejar Portal FCQ en la pantalla de inicio del iPhone: el sistema no permite un botón que lo haga solo. */
export function HojaAgregarAInicio({ visible, onCerrar }: { visible: boolean; onCerrar: () => void }) {
  return (
    <Hoja visible={visible} titulo="Agregar a la pantalla de inicio" onCerrar={onCerrar}>
      {PASOS.map((p, i) => (
        <View key={p.texto} style={est.paso}>
          <View style={est.icono}><Ionicons name={p.icono} size={22} color={colores.marino} /></View>
          <Text style={[s.item, { flex: 1 }]}><Text style={est.numero}>{i + 1}. </Text>{p.texto}</Text>
        </View>
      ))}
      <Text style={[s.filaDetalle, { marginTop: espacio.s, marginBottom: espacio.m }]}>La primera vez que la abras desde ahí te va a pedir iniciar sesión de nuevo.</Text>
      <Boton texto="Entendido" onPress={onCerrar} />
    </Hoja>
  );
}

/** En el acceso: cómo dejarla como una app o, si se abrió dentro de otra app, que hay que pasar a Safari. */
export function AyudaDelIphone() {
  const [abierta, setAbierta] = useState(false);
  if (INSTALACION.dentroDe) {
    return <Mensaje tipo="info" texto={`Se abrió dentro de ${INSTALACION.dentroDe}, y ahí Google no deja iniciar sesión. Tocá los tres puntos y elegí abrir en ${INSTALACION.iphone ? 'Safari' : 'el navegador'}.`} />;
  }
  if (!sePuedeAgregar()) return null;
  return (
    <>
      <Boton texto="Tenerla como app en tu iPhone" icono="phone-portrait-outline" variante="fantasma" compacto estilo={{ alignSelf: 'center' }} onPress={() => setAbierta(true)} />
      <HojaAgregarAInicio visible={abierta} onCerrar={() => setAbierta(false)} />
    </>
  );
}

const est = crearEstilos(() => ({
  paso: { flexDirection: 'row', alignItems: 'center', gap: espacio.m, marginBottom: espacio.m },
  icono: { width: 44, height: 44, borderRadius: 14, backgroundColor: fondos.cielo, alignItems: 'center', justifyContent: 'center' },
  numero: { fontFamily: fuentes.bold },
}));
