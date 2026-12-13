import Ionicons from '@expo/vector-icons/Ionicons';
import type React from 'react';
import { useState } from 'react';
import { Image, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { contenidoQr, estadoCarnet, formatearCi, semestresVigentes, textoSemestre, type Semestre } from '../lib/carnet';
import type { SocioDb } from '../lib/tipos-db';
import { fuentes, sombras } from '../tema';

/**
 * Carnet de socio del CEQ con el diseño del carnet físico (2.º semestre 2026).
 * Siempre claro, también en modo oscuro: es una credencial, no una pantalla.
 * `cara="frente"` muestra nombre, carrera, C.I. y semestres vigentes;
 * `cara="dorso"` muestra el QR y los datos de contacto.
 */
const C = {
  franja: '#3FA2D5',
  franjaOscura: '#0E4F8C',
  marino: '#093F73',
  gris: '#5D799F',
  enlace: '#1485C8',
  fondoA: '#FFFFFF',
  fondoB: '#E4F0FA',
  texto: '#000000',
  rojo: '#B23A3A',
};
const emblema = require('../../assets/carnet-emblema.png');
const mascota = require('../../assets/carnet-mascota.png');

/** Texto de la credencial: no crece con la letra grande del sistema, o se saldría de la tarjeta. */
const Tx = (p: React.ComponentProps<typeof Text>) => <Text allowFontScaling={false} {...p} />;

const AVISO = { vencido: 'VENCIDO', inactivo: 'DE BAJA' };
/** Proporción de una tarjeta de crédito, igual que el carnet físico. */
const PROPORCION = 85.7 / 54;
/** El dorso es más alto que una tarjeta: el QR tiene que quedar grande para leerlo en la puerta. */
const PROPORCION_DORSO = 1.12;
const ANCHO_BASE = 340;

export function Carnet({
  socio,
  carrera,
  cara = 'frente',
  foto,
  ahora = new Date(),
}: {
  socio: SocioDb;
  carrera?: string | null;
  cara?: 'frente' | 'dorso';
  foto?: string | null;
  ahora?: Date;
}) {
  const [ancho, setAncho] = useState(ANCHO_BASE);
  const u = ancho / ANCHO_BASE; // todo se escala con el ancho de la tarjeta
  const proporcion = cara === 'frente' ? PROPORCION : PROPORCION_DORSO;
  const alto = ancho / proporcion;
  const estado = estadoCarnet(socio, ahora);
  const aviso = estado === 'vigente' ? null : AVISO[estado];
  const vence = socio.vigente_hasta ? textoSemestre(socio.vigente_hasta) : null;
  const etiqueta = `Carnet de socio de ${socio.nombre}, ${cara}${vence ? `, vence el ${vence}` : ''}${aviso ? `, ${aviso.toLowerCase()}` : ''}`;

  return (
    <View
      onLayout={(e) => setAncho(e.nativeEvent.layout.width || ANCHO_BASE)}
      style={[{ width: '100%', aspectRatio: proporcion, borderRadius: 14 * u, overflow: 'hidden', backgroundColor: C.fondoA }, sombras.media]}
      accessibilityLabel={etiqueta}
    >
      <Svg width={ancho} height={alto} style={{ position: 'absolute' }}>
        <Defs>
          <LinearGradient id={`fondo-${cara}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={cara === 'frente' ? C.fondoA : '#C7E0F4'} />
            <Stop offset={cara === 'frente' ? '0.55' : '0.5'} stopColor="#FFFFFF" />
            <Stop offset="1" stopColor={C.fondoB} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width={ancho} height={alto} fill={`url(#fondo-${cara})`} />
        {cara === 'frente' && (
          <>
            {/* Franja azul con borde ondulado, como el carnet físico */}
            <Path
              d={`M0 0 H${0.3 * ancho} C${0.25 * ancho} ${0.2 * alto}, ${0.33 * ancho} ${0.4 * alto}, ${0.27 * ancho} ${0.6 * alto} C${0.24 * ancho} ${0.8 * alto}, ${0.3 * ancho} ${0.9 * alto}, ${0.26 * ancho} ${alto} H0 Z`}
              fill="#BEE0F3"
            />
            <Path
              d={`M0 0 H${0.27 * ancho} C${0.22 * ancho} ${0.2 * alto}, ${0.3 * ancho} ${0.4 * alto}, ${0.24 * ancho} ${0.6 * alto} C${0.21 * ancho} ${0.8 * alto}, ${0.27 * ancho} ${0.9 * alto}, ${0.23 * ancho} ${alto} H0 Z`}
              fill={C.franja}
            />
            <Path d={`M0 ${alto} H${0.23 * ancho} C${0.2 * ancho} ${0.93 * alto}, ${0.1 * ancho} ${0.97 * alto}, 0 ${0.93 * alto} Z`} fill={C.franjaOscura} />
          </>
        )}
      </Svg>

      {cara === 'frente' ? (
        <>
          <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '22%', alignItems: 'center', justifyContent: 'center' }}>
            <Image source={emblema} style={{ width: 62 * u, height: 56 * u }} resizeMode="contain" />
            <Tx style={{ fontFamily: fuentes.bold, fontSize: 24 * u, color: '#FFFFFF', marginTop: 4 * u }}>CEQ</Tx>
            <Tx style={{ fontFamily: fuentes.medium, fontSize: 8.5 * u, color: '#FFFFFF' }}>- UNA -</Tx>
          </View>

          <View style={{ position: 'absolute', left: '29%', right: 12 * u, top: 10 * u, bottom: 10 * u }}>
            <Tx style={{ fontFamily: fuentes.bold, fontSize: 13.5 * u, color: C.marino }} numberOfLines={1}>Centro de Estudiantes de Química</Tx>
            <Tx style={{ fontFamily: fuentes.medium, fontSize: 9.5 * u, color: C.gris }} numberOfLines={1}>Facultad de Ciencias Químicas - UNA</Tx>
            <Tx style={{ fontFamily: fuentes.bold, fontSize: 17 * u, color: C.franja, marginTop: 8 * u, letterSpacing: 0.5 }}>CARNET DE SOCIO</Tx>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 * u }}>
              <View style={{ height: 1.5 * u, width: 150 * u, backgroundColor: '#BFE0F3' }} />
              <View style={{ width: 5 * u, height: 5 * u, borderRadius: 3 * u, backgroundColor: C.franja, marginLeft: -2 * u }} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', marginTop: 6 * u }}>
              <View style={{ flex: 1 }}>
                <Tx style={{ fontFamily: fuentes.bold, fontSize: 17 * u, color: C.texto }} numberOfLines={2}>{socio.nombre}</Tx>
                {carrera ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 * u, marginTop: 4 * u }}>
                    <Ionicons name="person" size={11 * u} color={C.franja} />
                    <Tx style={{ fontFamily: fuentes.regular, fontSize: 10.5 * u, color: C.texto }} numberOfLines={1}>{carrera}</Tx>
                  </View>
                ) : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 * u, marginTop: 2 * u }}>
                  <Ionicons name="card" size={11 * u} color={C.franja} />
                  <Tx style={{ fontFamily: fuentes.regular, fontSize: 10.5 * u, color: C.texto }}>C.I. {formatearCi(socio.ci)}</Tx>
                </View>
              </View>
              {foto ? (
                <Image
                  source={{ uri: foto }}
                  style={{ width: 40 * u, height: 50 * u, borderRadius: 6 * u, borderWidth: 1.5 * u, borderColor: C.franja, marginLeft: 8 * u }}
                  accessibilityLabel={`Foto de ${socio.nombre}`}
                />
              ) : null}
            </View>
            <View style={{ flex: 1 }} />
            <TablaSemestres vigente={socio.vigente_hasta} ahora={ahora} u={u} estado={estado} />
          </View>

          {aviso && (
            <View style={{ position: 'absolute', right: 12 * u, bottom: 12 * u, backgroundColor: '#FFFFFF', borderRadius: 5 * u, paddingHorizontal: 7 * u, paddingVertical: 3 * u, borderWidth: 1, borderColor: C.rojo }}>
              <Tx style={{ fontFamily: fuentes.bold, fontSize: 9 * u, color: C.rojo, letterSpacing: 1 }}>{aviso}</Tx>
            </View>
          )}
        </>
      ) : (
        <>
          <Image source={mascota} style={{ position: 'absolute', right: 8 * u, bottom: 6 * u, width: 150 * u, height: 160 * u, opacity: 0.55 }} resizeMode="contain" />
          <View style={{ position: 'absolute', left: 18 * u, top: 16 * u, right: 18 * u, bottom: 14 * u }}>
            <Tx style={{ fontFamily: fuentes.bold, fontSize: 17 * u, color: C.marino, lineHeight: 20 * u }}>Centro de{'\n'}Atención al Socio</Tx>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 * u, marginTop: 8 * u }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 * u }}>
                <Ionicons name="logo-instagram" size={13 * u} color={C.enlace} />
                <Tx style={{ fontFamily: fuentes.semibold, fontSize: 10 * u, color: C.marino }}>ceq_oficial</Tx>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 * u }}>
                <Ionicons name="mail-outline" size={13 * u} color={C.enlace} />
                <Tx style={{ fontFamily: fuentes.semibold, fontSize: 10 * u, color: C.marino }}>ceq@qui.una.py</Tx>
              </View>
            </View>
            <View
              style={[
                { marginTop: 'auto', alignSelf: 'flex-start', backgroundColor: '#FFFFFF', borderRadius: 10 * u, padding: 12 * u },
                aviso ? { opacity: 0.35 } : null,
              ]}
            >
              <QRCode value={contenidoQr(socio.codigo_qr)} size={Math.round(0.5 * ancho)} color={C.marino} backgroundColor="#FFFFFF" />
            </View>
          </View>
          {aviso && (
            <View style={{ position: 'absolute', right: 12 * u, top: 12 * u, backgroundColor: '#FFFFFF', borderRadius: 5 * u, paddingHorizontal: 7 * u, paddingVertical: 3 * u, borderWidth: 1, borderColor: C.rojo }}>
              <Tx style={{ fontFamily: fuentes.bold, fontSize: 10 * u, color: C.rojo, letterSpacing: 1 }}>{aviso}</Tx>
            </View>
          )}
        </>
      )}
    </View>
  );
}

/** Tabla de semestres como la del carnet físico: años arriba, 1.º y 2.º abajo. */
function TablaSemestres({ vigente, ahora, u, estado }: { vigente: string | null; ahora: Date; u: number; estado: 'vigente' | 'vencido' | 'inactivo' }) {
  const apagada = estado !== 'vigente';
  if (!vigente) {
    return <Tx style={{ fontFamily: fuentes.medium, fontSize: 9.5 * u, color: C.gris }}>Sin vencimiento</Tx>;
  }
  const semestres = semestresVigentes(vigente, ahora);
  if (estado === 'vencido' || semestres.length === 0) {
    return <Tx style={{ fontFamily: fuentes.medium, fontSize: 9.5 * u, color: C.rojo }}>Venció en {textoSemestre(vigente)}</Tx>;
  }
  const porAnio: { anio: number; lista: Semestre[] }[] = [];
  for (const s of semestres) {
    const ultimo = porAnio[porAnio.length - 1];
    if (ultimo && ultimo.anio === s.anio) ultimo.lista.push(s);
    else porAnio.push({ anio: s.anio, lista: [s] });
  }
  const borde = { borderWidth: 0.8 * u, borderColor: '#1B1B1B' };
  return (
    <View style={{ flexDirection: 'row', alignSelf: 'flex-start', opacity: apagada ? 0.45 : 1 }} accessibilityLabel={`Vigente hasta ${textoSemestre(vigente)}`}>
      {porAnio.map(({ anio, lista }) => (
        <View key={anio} style={[{ backgroundColor: '#FFFFFF' }, borde, { marginLeft: -0.8 * u }]}>
          <View style={[{ alignItems: 'center', paddingVertical: 1.5 * u, borderBottomWidth: 0.8 * u, borderColor: '#1B1B1B' }]}>
            <Tx style={{ fontFamily: fuentes.bold, fontSize: 8 * u, color: C.texto }}>{anio}</Tx>
          </View>
          <View style={{ flexDirection: 'row' }}>
            {lista.map((s, i) => (
              <View key={s.semestre} style={{ width: 26 * u, alignItems: 'center', paddingVertical: 1.5 * u, borderLeftWidth: i ? 0.8 * u : 0, borderColor: '#1B1B1B' }}>
                <Tx style={{ fontFamily: fuentes.semibold, fontSize: 7.5 * u, color: C.texto }}>{s.semestre}.º</Tx>
                <Tx style={{ fontFamily: fuentes.regular, fontSize: 6.5 * u, color: C.texto }}>Sem.</Tx>
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}
