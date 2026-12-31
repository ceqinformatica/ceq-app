import { useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { partirEnlaces } from '../../lib/enlaces';
import { leerContenido } from '../../lib/aviso-formato';
import { AvisoContenido } from '../../components/AvisoContenido';
import { Image, Text, View } from 'react-native';
import { AvisoSinConexion, BarraSuperior, Cargando, EstadoVacio, Pantalla, s } from '../../components/ui';
import { cargarAviso, haceCuanto } from '../../datos/ceq';
import { deLaListaYa } from '../../datos/cache';
import { usarDatos } from '../../datos/usarDatos';
import type { AvisoDb } from '../../lib/tipos-db';
import { colores, espacio, fondos, fuentes, radio, texto } from '../../tema';
import { useTema } from '../../context/TemaProvider';
import { volverA } from '../../components/Transformacion';

const volver = () => volverA('/avisos');

export default function Aviso() {
  useTema();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { datos: aviso, cargando, refrescando, error, sinConexion, recargar } = usarDatos(() => cargarAviso(id ?? ''), [id], {
    cache: `aviso:${id}`,
    yaLeido: () => deLaListaYa<AvisoDb>('avisos', (a) => a.id === id),
  });
  const formato = aviso ? leerContenido(aviso.contenido) : null;
  return (
    <Pantalla>
      <BarraSuperior titulo="Aviso" onVolver={volver} />
      <AvisoSinConexion texto={sinConexion && aviso ? error : null} />
      {cargando && !aviso ? (
        <Cargando />
      ) : !aviso ? (
        // Con error no se sabe si el aviso existe (por ejemplo, sin conexión): se ofrece reintentar (UX-6).
        error ? (
          <EstadoVacio icono="cloud-offline-outline" titulo="No pudimos cargar el aviso" texto={error} accion={{ texto: 'Reintentar', onPress: recargar, cargando: refrescando }} />
        ) : (
          <EstadoVacio icono="megaphone-outline" titulo="Este aviso ya no está disponible" />
        )
      ) : (
        <View>
          <Text style={{ fontFamily: fuentes.semibold, fontSize: 12, color: colores.azul, letterSpacing: 0.6, textTransform: 'uppercase' }}>{haceCuanto(aviso.publicar_en ?? aviso.created_at)}</Text>
          <Text style={[texto.titulo, { color: colores.marino, marginTop: espacio.xs, marginBottom: espacio.l }]} accessibilityRole="header">{aviso.titulo}</Text>
          {formato ? (
            <AvisoContenido contenido={formato} />
          ) : null}
          {!formato && aviso.imagen_url ? (
            <Image source={{ uri: aviso.imagen_url }} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: radio.l, marginBottom: espacio.l, backgroundColor: fondos.tarjeta }} resizeMode="cover" accessibilityIgnoresInvertColors />
          ) : null}
          {!formato && (
          <Text style={[s.cuerpo, { fontSize: 16, lineHeight: 25 }]} selectable>
            {partirEnlaces(aviso.cuerpo).map((t, i) =>
              t.tipo === 'enlace' ? (
                <Text
                  key={i}
                  accessibilityRole="link"
                  style={{ color: colores.azul, textDecorationLine: 'underline' }}
                  onPress={() => WebBrowser.openBrowserAsync(t.valor).catch(() => {})}
                >
                  {t.valor}
                </Text>
              ) : (
                t.valor
              ),
            )}
          </Text>
          )}
        </View>
      )}
    </Pantalla>
  );
}
