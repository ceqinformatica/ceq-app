import Ionicons from '@expo/vector-icons/Ionicons';
import type React from 'react';
import { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import Svg, { Defs, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { contenidoQr, cuadrosCarnet, estadoCarnet, formatearCi, textoSemestre } from '../lib/carnet';
import type { SocioDb } from '../lib/tipos-db';
import { fuentes, sombras } from '../tema';

/**
 * Carnet de socio del CEQ con las medidas del carnet físico (2.º semestre 2026).
 * Siempre claro, también en modo oscuro: es una credencial, no una pantalla.
 * `cara="frente"`: nombre, carrera, C.I. y la tabla de semestres, con una X en los que ya pasaron.
 * `cara="dorso"`: contacto del CEQ, QR y la mascota. Con `onQr` el QR se puede tocar para ampliarlo.
 */
const C = {
  franja: '#3FA2D5',
  franjaOscura: '#0E4F8C',
  marino: '#093F73',
  gris: '#5D799F',
  fondoB: '#E4F0FA',
  texto: '#000000',
  rojo: '#B23A3A',
  linea: '#1B1B1B',
};
const emblema = require('../../assets/carnet-emblema.png');
const mascota = require('../../assets/carnet-mascota.png');

/** Texto de la credencial: no crece con la letra grande del sistema, o se saldría de la tarjeta. */
const Tx = (p: React.ComponentProps<typeof Text>) => <Text allowFontScaling={false} {...p} />;

const AVISO = { vencido: 'VENCIDO', inactivo: 'DE BAJA' };
/** Proporción de una tarjeta de crédito, igual que el carnet físico (85,7 × 54 mm). */
const PROPORCION = 85.7 / 54;
const ANCHO_BASE = 340;

export function Carnet({
  socio,
  carrera,
  cara = 'frente',
  foto,
  ahora = new Date(),
  onQr,
}: {
  socio: SocioDb;
  carrera?: string | null;
  cara?: 'frente' | 'dorso';
  foto?: string | null;
  ahora?: Date;
  onQr?: () => void;
}) {
  const [ancho, setAncho] = useState(ANCHO_BASE);
  const u = ancho / ANCHO_BASE; // todo se escala con el ancho de la tarjeta
  const alto = ancho / PROPORCION;
  const estado = estadoCarnet(socio, ahora);
  const aviso = estado === 'vigente' ? null : AVISO[estado];
  const vence = socio.vigente_hasta ? textoSemestre(socio.vigente_hasta) : null;
  const etiqueta = `Carnet de socio de ${socio.nombre}, ${cara}${vence ? `, vence el ${vence}` : ''}${aviso ? `, ${aviso.toLowerCase()}` : ''}`;

  return (
    <View style={{ width: '100%', maxWidth: 480, alignSelf: 'center' }}>
    <View
      onLayout={(e) => setAncho(e.nativeEvent.layout.width || ANCHO_BASE)}
      style={[{ width: '100%', aspectRatio: PROPORCION, borderRadius: 14 * u, overflow: 'hidden', backgroundColor: '#FFFFFF' }, sombras.media]}
      accessibilityLabel={etiqueta}
    >
      <Svg width={ancho} height={alto} style={{ position: 'absolute' }}>
        <Defs>
          <LinearGradient id={`fondo-${cara}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={cara === 'frente' ? '#FFFFFF' : '#C7E0F4'} />
            <Stop offset="0.5" stopColor="#FFFFFF" />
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
            <Tx style={{ fontFamily: fuentes.medium, fontSize: 9 * u, color: '#FFFFFF' }}>- UNA -</Tx>
          </View>

          {/* Cada bloque va a la altura del carnet físico (en % del alto de la tarjeta) */}
          <View style={{ position: 'absolute', left: '33%', right: 12 * u, top: '9%' }}>
            <Tx style={{ fontFamily: fuentes.bold, fontSize: 12.5 * u, color: C.marino }} numberOfLines={1}>Centro de Estudiantes de Química</Tx>
            <Tx style={{ fontFamily: fuentes.medium, fontSize: 9 * u, color: C.gris }} numberOfLines={1}>Facultad de Ciencias Químicas - UNA</Tx>
          </View>
          <View style={{ position: 'absolute', left: '33%', right: 12 * u, top: '27%' }}>
            <Tx style={{ fontFamily: fuentes.bold, fontSize: 18 * u, color: C.franja }}>CARNET DE SOCIO</Tx>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3 * u, width: '88%' }}>
              <View style={{ height: 1.5 * u, flex: 1, backgroundColor: '#BFE0F3' }} />
              <View style={{ width: 5 * u, height: 5 * u, borderRadius: 3 * u, backgroundColor: C.franja, marginLeft: -2 * u }} />
            </View>
          </View>
          <View style={{ position: 'absolute', left: '33%', right: foto ? 56 * u : 12 * u, top: '43%' }}>
            <Tx style={{ fontFamily: fuentes.bold, fontSize: 18 * u, color: C.texto }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{socio.nombre}</Tx>
          </View>
          <View style={{ position: 'absolute', left: '33%', right: foto ? 56 * u : 12 * u, top: '57%', gap: 3 * u }}>
            {carrera ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 * u }}>
                <Ionicons name="person" size={12 * u} color={C.franja} />
                <Tx style={{ fontFamily: fuentes.regular, fontSize: 11 * u, color: C.texto }} numberOfLines={1}>{carrera}</Tx>
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 * u }}>
              <Ionicons name="card" size={12 * u} color={C.franja} />
              <Tx style={{ fontFamily: fuentes.regular, fontSize: 11 * u, color: C.texto }}>C.I. {formatearCi(socio.ci)}</Tx>
            </View>
          </View>
          {foto ? (
            <Image
              source={{ uri: foto }}
              style={{ position: 'absolute', right: 12 * u, top: '45%', width: 38 * u, height: 48 * u, borderRadius: 6 * u, borderWidth: 1.5 * u, borderColor: C.franja }}
              accessibilityLabel={`Foto de ${socio.nombre}`}
            />
          ) : null}
          <View style={{ position: 'absolute', left: '33%', bottom: '5%' }}>
            <TablaSemestres socio={socio} ahora={ahora} u={u} />
          </View>

          {aviso && (
            <View style={{ position: 'absolute', left: 8 * u, bottom: '13%', backgroundColor: '#FFFFFF', borderRadius: 5 * u, paddingHorizontal: 7 * u, paddingVertical: 3 * u, borderWidth: 1, borderColor: C.rojo }}>
              <Tx style={{ fontFamily: fuentes.bold, fontSize: 9 * u, color: C.rojo, letterSpacing: 0.5 * u }}>{aviso}</Tx>
            </View>
          )}
        </>
      ) : (
        <>
          <Image source={mascota} style={{ position: 'absolute', right: '1%', bottom: '4%', width: '46%', height: '72%', opacity: 0.55 }} resizeMode="contain" />
          <View style={{ position: 'absolute', left: '9%', top: '11%' }}>
            <Tx style={{ fontFamily: fuentes.bold, fontSize: 17 * u, color: C.marino, lineHeight: 20 * u }}>Centro de{'\n'}Atención al Socio</Tx>
          </View>
          <View style={{ position: 'absolute', left: '9%', top: '31%', flexDirection: 'row', alignItems: 'center', gap: 12 * u }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 * u }}>
              <Ionicons name="logo-instagram" size={13 * u} color={C.franja} />
              <Tx style={{ fontFamily: fuentes.semibold, fontSize: 10 * u, color: C.marino }}>ceq_oficial</Tx>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 * u }}>
              <Ionicons name="mail-outline" size={13 * u} color={C.franja} />
              <Tx style={{ fontFamily: fuentes.semibold, fontSize: 10 * u, color: C.marino }}>ceq@qui.una.py</Tx>
            </View>
          </View>
          <Pressable
            onPress={onQr}
            disabled={!onQr}
            accessibilityRole={onQr ? 'button' : undefined}
            accessibilityLabel="Código QR del carnet"
            accessibilityHint={onQr ? 'Lo muestra más grande' : undefined}
            style={[
              { position: 'absolute', left: '9%', top: '41%', backgroundColor: '#FFFFFF', borderRadius: 10 * u, padding: 7 * u, ...sombras.suave },
              aviso ? { opacity: 0.35 } : null,
            ]}
          >
            <QRCode value={contenidoQr(socio.codigo_qr)} size={Math.round(0.19 * ancho)} color={C.marino} backgroundColor="#FFFFFF" />
          </Pressable>
          {aviso && (
            <View style={{ position: 'absolute', right: 12 * u, top: 12 * u, backgroundColor: '#FFFFFF', borderRadius: 5 * u, paddingHorizontal: 7 * u, paddingVertical: 3 * u, borderWidth: 1, borderColor: C.rojo }}>
              <Tx style={{ fontFamily: fuentes.bold, fontSize: 10 * u, color: C.rojo, letterSpacing: 0.5 * u }}>{aviso}</Tx>
            </View>
          )}
        </>
      )}
    </View>
    </View>
  );
}

/**
 * Tabla de semestres como la del carnet físico: años arriba, un cuadrito por semestre.
 * Cada semestre que ya pasó se tacha con una X; el actual y los siguientes quedan vacíos.
 */
function TablaSemestres({ socio, ahora, u }: { socio: SocioDb; ahora: Date; u: number }) {
  const cuadros = cuadrosCarnet(socio, ahora);
  const porAnio: { anio: number; lista: typeof cuadros }[] = [];
  for (const c of cuadros) {
    const ultimo = porAnio[porAnio.length - 1];
    if (ultimo && ultimo.anio === c.anio) ultimo.lista.push(c);
    else porAnio.push({ anio: c.anio, lista: [c] });
  }
  const pasados = cuadros.filter((c) => c.pasado).length;
  return (
    <View
      style={{ flexDirection: 'row', backgroundColor: '#FFFFFF', borderWidth: 0.8 * u, borderColor: C.linea }}
      accessible
      accessibilityLabel={`Semestres del carnet: ${pasados} de ${cuadros.length} ya pasaron`}
    >
      {porAnio.map(({ anio, lista }, i) => (
        <View key={anio} style={{ borderLeftWidth: i ? 0.8 * u : 0, borderColor: C.linea }}>
          <View style={{ alignItems: 'center', paddingVertical: 1.5 * u, borderBottomWidth: 0.8 * u, borderColor: C.linea }}>
            <Tx style={{ fontFamily: fuentes.bold, fontSize: 8 * u, color: C.texto }}>{anio}</Tx>
          </View>
          <View style={{ flexDirection: 'row' }}>
            {lista.map((c, j) => (
              <View key={c.semestre} style={{ width: 25 * u, alignItems: 'center', justifyContent: 'center', paddingVertical: 2 * u, borderLeftWidth: j ? 0.8 * u : 0, borderColor: C.linea }}>
                <Tx style={{ fontFamily: fuentes.semibold, fontSize: 8 * u, color: C.texto, opacity: c.pasado ? 0.4 : 1 }}>{c.semestre}°</Tx>
                <Tx style={{ fontFamily: fuentes.regular, fontSize: 7 * u, color: C.texto, opacity: c.pasado ? 0.4 : 1 }}>Sem.</Tx>
                {c.pasado && (
                  <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={`${c.semestre === 1 ? '1.er' : '2.º'} semestre ${c.anio}: ya pasó`}>
                    <Svg width="100%" height="100%">
                      <Line x1="14%" y1="14%" x2="86%" y2="86%" stroke={C.marino} strokeWidth={1 * u} strokeLinecap="round" />
                      <Line x1="86%" y1="14%" x2="14%" y2="86%" stroke={C.marino} strokeWidth={1 * u} strokeLinecap="round" />
                    </Svg>
                  </View>
                )}
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}
