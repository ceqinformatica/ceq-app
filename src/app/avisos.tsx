import { useEffect } from 'react';
import { Image, Text } from 'react-native';
import { AvisoSinConexion, BarraSuperior, Cargando, EstadoVacio, Pantalla, s, Tarjeta } from '../components/ui';
import { cargarAvisos, haceCuanto } from '../datos/ceq';
import { usarDatos } from '../datos/usarDatos';
import { colores, fondos, fuentes, radio } from '../tema';
import { useTema } from '../context/TemaProvider';
import { useSesion } from '../context/SesionProvider';
import { ActivarAvisos } from '../components/ActivarAvisos';
import { WEB_ESTUDIANTES } from '../lib/version-web';
import { pedirPermisoAlAbrirAvisos } from '../lib/notificaciones';
import { abrirPantalla, volverA } from '../components/Transformacion';

const volver = () => volverA('/ceq');

export default function Avisos() {
  useTema();
  const { sesion } = useSesion();
  const conSesion = !!sesion;
  // La primera vez que se entra con sesión, se pide el permiso de notificaciones (B5).
  useEffect(() => {
    pedirPermisoAlAbrirAvisos(conSesion).catch(() => {});
  }, [conSesion]);
  const { datos, cargando, error, refrescando, recargar, sinConexion } = usarDatos(() => cargarAvisos(50), [], { cache: 'avisos' });
  return (
    <Pantalla refrescando={refrescando} onRefrescar={recargar}>
      <BarraSuperior titulo="Avisos del CEQ" onVolver={volver} />
      <AvisoSinConexion texto={sinConexion && datos ? error : null} />
      {WEB_ESTUDIANTES && <ActivarAvisos soloBoton />}
      {cargando && !datos ? (
        <Cargando />
      ) : !datos?.length ? (
        <EstadoVacio icono="megaphone-outline" titulo={error ? 'No pudimos cargar los avisos' : 'Sin avisos por ahora'} texto={error ?? 'Cuando el CEQ publique algo, lo vas a ver acá.'} />
      ) : (
        datos.map((a) => (
          <Tarjeta key={a.id} onPress={() => abrirPantalla(`/aviso/${a.id}`)} etiqueta={a.titulo}>
            {a.imagen_url ? <Image source={{ uri: a.imagen_url }} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: radio.m, marginBottom: 10, backgroundColor: fondos.tarjeta }} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
            <Text style={{ fontFamily: fuentes.semibold, fontSize: 11, color: colores.azul, letterSpacing: 0.4, marginBottom: 4, textTransform: 'uppercase' }}>{haceCuanto(a.publicar_en ?? a.created_at)}</Text>
            <Text style={[s.filaTitulo, { fontSize: 16, color: colores.marino }]}>{a.titulo}</Text>
            <Text style={[s.filaDetalle, { marginTop: 4 }]} numberOfLines={3}>{a.cuerpo}</Text>
          </Tarjeta>
        ))
      )}
    </Pantalla>
  );
}
