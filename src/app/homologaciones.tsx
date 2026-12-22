import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { AvisoSinConexion, BarraSuperior, Boton, Campo, Cargando, Chip, EstadoVacio, Mensaje, Pantalla, s, Seccion, Tarjeta } from '../components/ui';
import { cargarHomologaciones } from '../datos/homologaciones';
import { usarDatos } from '../datos/usarDatos';
import { agruparHomologaciones, carrerasConDatos, etiquetaNivel, nombreCarrera } from '../lib/homologaciones';
import { colores, espacio } from '../tema';
import { useTema } from '../context/TemaProvider';

const volver = () => (router.canGoBack() ? router.back() : router.replace('/ceq'));

export default function Homologaciones() {
  useTema();
  const { datos, cargando, error, refrescando, recargar, sinConexion } = usarDatos(cargarHomologaciones, [], { cache: 'homologaciones' });
  const [elegida, setElegida] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState('');

  const carreras = useMemo(() => carrerasConDatos(datos ?? []), [datos]);
  const carrera = elegida && carreras.includes(elegida) ? elegida : carreras[0] ?? null;
  const grupos = useMemo(() => (carrera ? agruparHomologaciones(datos ?? [], carrera, busqueda) : []), [datos, carrera, busqueda]);

  const hay2026 = useMemo(() => (datos ?? []).some((h) => h.carrera === carrera && h.plan_origen === '2018' && h.plan_destino === '2026'), [datos, carrera]);

  return (
    <Pantalla refrescando={refrescando} onRefrescar={recargar}>
      <BarraSuperior titulo="Materias homologables" onVolver={volver} />
      <AvisoSinConexion texto={sinConexion && datos ? error : null} />
      <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>
        Si aprobaste la materia del plan viejo, la facultad te la reconoce como la del plan nuevo. Cuando figuran dos materias unidas con "y" (por ejemplo Física I y Física II), tenés que haber aprobado las dos (salvo que la "y" sea parte del nombre de una sola materia).
      </Text>

      <Boton texto="Calcular qué me reconocen si me cambio de plan" variante="suave" icono="calculator-outline" onPress={() => router.push('/cambio-plan')} estilo={{ marginBottom: espacio.m }} />

      {cargando && !datos ? (
        <Cargando />
      ) : !datos?.length ? (
        <EstadoVacio icono="swap-horizontal-outline" titulo={error ? 'No pudimos cargar las homologaciones' : 'Todavía no hay homologaciones cargadas'} texto={error ?? 'El CEQ las va a ir publicando.'} />
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espacio.s, paddingBottom: espacio.m }}>
            {carreras.map((c) => <Chip key={c} texto={nombreCarrera(c)} elegido={carrera === c} onPress={() => setElegida(c)} />)}
          </ScrollView>
          <Campo etiqueta="Buscar materia" value={busqueda} onChangeText={setBusqueda} placeholder="Ej.: Cálculo, Física" autoCorrect={false} limpiable />
          {!grupos.length ? (
            <EstadoVacio icono="search-outline" titulo="No encontramos esa materia" texto="Probá con otra palabra. Solo figuran las materias que la facultad homologa." />
          ) : (
            grupos.map((g) => (
              <View key={g.clave}>
                <Seccion>{`Plan ${g.origen} a plan ${g.destino} (${g.filas.length})`}</Seccion>
                <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
                  {g.filas.map((f, i) => (
                    <View
                      key={f.id}
                      accessible
                      accessibilityLabel={[
                        `${f.materia_origen}, plan ${g.origen}${etiquetaNivel(f.nivel_origen) ? `, ${etiquetaNivel(f.nivel_origen)}` : ''}`,
                        `se reconoce como ${f.materia_destino}, plan ${g.destino}${etiquetaNivel(f.nivel_destino) ? `, ${etiquetaNivel(f.nivel_destino)}` : ''}`,
                        f.nota ?? '',
                      ].filter(Boolean).join('. ')}
                      style={{ paddingVertical: espacio.m, borderBottomWidth: i === g.filas.length - 1 ? 0 : 1, borderBottomColor: colores.linea }}
                    >
                      <Text style={[s.filaDetalle]}>{[`Plan ${g.origen}`, etiquetaNivel(f.nivel_origen)].filter(Boolean).join(' · ')}</Text>
                      <Text style={[s.filaTitulo, { color: colores.marino }]}>{f.materia_origen}</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.s, marginVertical: 4 }}>
                        <Ionicons name="arrow-down" size={16} color={colores.azul} />
                        <Text style={s.filaDetalle}>{[`Plan ${g.destino}`, etiquetaNivel(f.nivel_destino)].filter(Boolean).join(' · ')}</Text>
                      </View>
                      <Text style={[s.filaTitulo, { color: colores.marino }]}>{f.materia_destino}</Text>
                      {f.nota ? <Text style={[s.filaDetalle, { marginTop: 4 }]}>{f.nota}</Text> : null}
                    </View>
                  ))}
                </Tarjeta>
                <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>{`Fuente: ${g.fuentes.join('; ')}`}</Text>
              </View>
            ))
          )}
        </>
      )}

      {datos && carrera && !hay2026 && (
        <Mensaje
          tipo="info"
          texto="Del plan 2018 al 2026 todavía no hay una equivalencia oficial publicada por la FCQ para esta carrera: cuando salga, el CEQ la carga acá. Mientras tanto, consultá en Secretaría Académica."
        />
      )}
      <View style={{ height: espacio.xl }} />
    </Pantalla>
  );
}
