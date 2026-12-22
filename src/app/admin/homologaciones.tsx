import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { BarraSuperior, BotonFlotante, Campo, Cargando, Chip, EstadoVacio, Insignia, Pantalla, s, Seccion, Tarjeta } from '../../components/ui';
import { cargarHomologacionesAdmin } from '../../datos/homologaciones';
import { usarDatos } from '../../datos/usarDatos';
import { agruparHomologaciones, carrerasConDatos, nombreCarrera } from '../../lib/homologaciones';
import { colores, espacio, fondos } from '../../tema';
import { useTema } from '../../context/TemaProvider';

const volver = () => (router.canGoBack() ? router.back() : router.replace('/admin'));

export default function HomologacionesAdmin() {
  useTema();
  const { datos, cargando, error, refrescando, recargar } = usarDatos(cargarHomologacionesAdmin, []);
  const [elegida, setElegida] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const carreras = useMemo(() => carrerasConDatos(datos ?? []), [datos]);
  const carrera = elegida && carreras.includes(elegida) ? elegida : carreras[0] ?? null;
  const grupos = useMemo(() => (carrera ? agruparHomologaciones(datos ?? [], carrera, busqueda) : []), [datos, carrera, busqueda]);
  const nueva = () => router.push(carrera ? `/admin/homologacion?carrera=${encodeURIComponent(carrera)}` : '/admin/homologacion');

  return (
    <View style={{ flex: 1 }}>
      <Pantalla refrescando={refrescando} onRefrescar={recargar}>
        <BarraSuperior titulo="Homologaciones" onVolver={volver} />
        <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>
          Qué materia de un plan se reconoce en otro. Lo que edites lo ven todos los estudiantes al instante. Para cargar el plan 2018 a 2026, agregá filas con los planes 2018 y 2026 cuando la facultad publique la equivalencia.
        </Text>
        {cargando && !datos ? (
          <Cargando />
        ) : !datos?.length ? (
          <EstadoVacio icono="swap-horizontal-outline" titulo={error ? 'No pudimos cargar las homologaciones' : 'Todavía no hay homologaciones'} texto={error ?? 'Cargá la primera con el botón +.'} accion={{ texto: 'Nueva homologación', onPress: nueva }} />
        ) : (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espacio.s, paddingBottom: espacio.m }}>
              {carreras.map((c) => <Chip key={c} texto={nombreCarrera(c)} elegido={carrera === c} onPress={() => setElegida(c)} />)}
            </ScrollView>
            <Campo etiqueta="Buscar" value={busqueda} onChangeText={setBusqueda} placeholder="Nombre de la materia" autoCorrect={false} limpiable />
            {!grupos.length ? (
              <EstadoVacio icono="search-outline" titulo="No encontramos esa materia" texto="Probá con otra palabra." />
            ) : (
              grupos.map((g) => (
                <View key={g.clave}>
                  <Seccion>{`Plan ${g.origen} a plan ${g.destino} (${g.filas.length})`}</Seccion>
                  {g.filas.map((f) => (
                    <Tarjeta key={f.id} onPress={() => router.push(`/admin/homologacion?id=${f.id}`)} etiqueta={`Editar ${f.materia_origen}, se reconoce como ${f.materia_destino}${f.publicado ? '' : ', oculta'}`}>
                      {!f.publicado && (
                        <View style={{ flexDirection: 'row', marginBottom: espacio.s }}>
                          <Insignia texto="Oculta" color={colores.gris} fondo={fondos.grisFondo} icono="eye-off-outline" />
                        </View>
                      )}
                      <Text style={[s.filaTitulo, { color: colores.marino }]}>{f.materia_origen}</Text>
                      <Text style={[s.filaDetalle, { marginTop: 4 }]}>{`se reconoce como ${f.materia_destino}`}</Text>
                    </Tarjeta>
                  ))}
                </View>
              ))
            )}
          </>
        )}
        <View style={{ height: 72 }} />
      </Pantalla>
      <BotonFlotante etiqueta="Nueva homologación" onPress={nueva} />
    </View>
  );
}
