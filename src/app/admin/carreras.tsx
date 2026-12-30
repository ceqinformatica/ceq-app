import { Text, View } from 'react-native';
import { BarraSuperior, BotonFlotante, Cargando, EstadoVacio, Insignia, Pantalla, s, Tarjeta } from '../../components/ui';
import { cargarCarrerasAdmin } from '../../datos/catalogo-admin';
import { usarDatos } from '../../datos/usarDatos';
import { colores, espacio, fondos } from '../../tema';
import { useTema } from '../../context/TemaProvider';
import { abrirPantalla, volverA } from '../../components/Transformacion';
import { Nombre } from '../../components/toque';

const volver = () => volverA('/admin');

export default function CarrerasAdmin() {
  useTema();
  const { datos, cargando, error, refrescando, recargar } = usarDatos(cargarCarrerasAdmin, []);
  return (
    <View style={{ flex: 1 }}>
      <Pantalla refrescando={refrescando} onRefrescar={recargar}>
        <BarraSuperior titulo="Carreras y planes" onVolver={volver} />
        <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>
          Tocá una carrera para editar sus planes, materias, correlativas, optativas y reglas de firma. Lo que cambies lo ven todos los estudiantes al abrir la pantalla, sin app nueva.
        </Text>
        {cargando && !datos ? (
          <Cargando />
        ) : !datos?.carreras.length ? (
          <EstadoVacio icono="school-outline" titulo={error ? 'No pudimos cargar las carreras' : 'Todavía no hay carreras'} texto={error ?? 'Cargá la primera con el botón +.'} />
        ) : (
          datos.carreras.map((c) => {
            const planes = datos.planes.filter((p) => p.carrera_id === c.id);
            return (
              <Tarjeta key={c.id} onPress={() => abrirPantalla(`/admin/carrera?id=${c.id}`)} etiqueta={`Editar ${c.nombre}`}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.s, flexWrap: 'wrap' }}>
                  <Nombre style={[s.filaTitulo, { color: colores.marino, flexShrink: 1 }]}>{c.nombre}</Nombre>
                  {c.sigla ? <Insignia texto={c.sigla} /> : null}
                  {!c.activa && <Insignia texto="Oculta" color={colores.gris} fondo={fondos.grisFondo} icono="eye-off-outline" />}
                </View>
                <Text style={[s.filaDetalle, { marginTop: 4 }]}>
                  {c.semestres} semestres - {planes.length === 0 ? 'sin planes' : planes.map((p) => p.nombre).join(', ')}
                </Text>
              </Tarjeta>
            );
          })
        )}
        <View style={{ height: 72 }} />
      </Pantalla>
      <BotonFlotante etiqueta="Nueva carrera" onPress={() => abrirPantalla('/admin/carrera')} />
    </View>
  );
}
