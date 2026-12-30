import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { AvisoSinConexion, BarraSuperior, Boton, Campo, Cargando, Chip, EstadoVacio, Insignia, Mensaje, Pantalla, s, Segmentado, Seccion, Tarjeta } from '../components/ui';
import { cargarHomologaciones } from '../datos/homologaciones';
import { usarDatos } from '../datos/usarDatos';
import { agruparHomologaciones, carrerasConDatos, etiquetaNivel, nombreCarrera, soloTipo, tituloGrupo, TIPOS_HOMOLOGACION, type TipoHomologacion } from '../lib/homologaciones';
import { colores, espacio, fondos } from '../tema';
import { useTema } from '../context/TemaProvider';
import { abrirPantalla, volverA } from '../components/Transformacion';
import { Cambia } from '../components/cambio';

const volver = () => volverA('/ceq');

export default function Homologaciones() {
  useTema();
  const { datos, cargando, error, refrescando, recargar, sinConexion } = usarDatos(cargarHomologaciones, [], { cache: 'homologaciones' });
  const [tipo, setTipo] = useState<TipoHomologacion>('homologacion');
  const [elegida, setElegida] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const info = TIPOS_HOMOLOGACION[tipo];

  const delTipo = useMemo(() => soloTipo(datos ?? [], tipo), [datos, tipo]);
  const carreras = useMemo(() => carrerasConDatos(delTipo), [delTipo]);
  const carrera = elegida && carreras.includes(elegida) ? elegida : carreras[0] ?? null;
  const grupos = useMemo(() => (carrera ? agruparHomologaciones(delTipo, carrera, busqueda, tipo) : []), [delTipo, carrera, busqueda, tipo]);
  const hay2026 = useMemo(
    () => soloTipo(datos ?? [], 'homologacion').some((h) => h.carrera === carrera && h.plan_origen === '2018' && h.plan_destino === '2026'),
    [datos, carrera],
  );

  return (
    <Pantalla refrescando={refrescando} onRefrescar={recargar}>
      <BarraSuperior titulo="Homologación y convalidación" onVolver={volver} />
      <AvisoSinConexion texto={sinConexion && datos ? error : null} />

      <Segmentado
        opciones={[{ valor: 'homologacion', texto: 'Homologación' }, { valor: 'convalidacion', texto: 'Convalidación' }]}
        valor={tipo}
        onCambio={(t) => { setTipo(t); setElegida(null); setBusqueda(''); }}
        estilo={{ marginBottom: espacio.m }}
      />

      <Cambia clave={`${tipo}|${carrera ?? ''}`}>
      <Tarjeta variante="celeste" estilo={{ marginBottom: espacio.l }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.s, marginBottom: espacio.s }}>
          <Ionicons name={info.icono} size={20} color={colores.marino} />
          <Text style={[s.filaTitulo, { color: colores.marino }]} accessibilityRole="header">{`¿Qué es la ${info.titulo.toLowerCase()}?`}</Text>
        </View>
        <Text style={s.filaDetalle}>{info.quees}</Text>
        <Text style={[s.filaDetalle, { marginTop: espacio.s }]}>{info.comoSeResuelve}</Text>
        <View style={{ marginTop: espacio.m, gap: espacio.s }}>
          <Boton texto={`Cómo se pide la ${info.titulo.toLowerCase()}`} icono="document-text-outline" variante="secundario" compacto onPress={() => abrirPantalla(`/tramite/clave:${info.tramite}`)} />
          {tipo === 'homologacion' && (
            <Boton texto="Calcular qué me reconocen si me cambio de plan" variante="suave" icono="calculator-outline" compacto onPress={() => abrirPantalla('/cambio-plan')} />
          )}
        </View>
      </Tarjeta>

      {cargando && !datos ? (
        <Cargando />
      ) : !delTipo.length ? (
        <EstadoVacio icono={info.icono} titulo={error ? 'No pudimos cargar la lista' : info.vacio} texto={error ?? info.vacioTexto} />
      ) : (
        <>
          {carreras.length > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espacio.s, paddingBottom: espacio.m }}>
              {carreras.map((c) => <Chip key={c} texto={nombreCarrera(c)} elegido={carrera === c} onPress={() => setElegida(c)} />)}
            </ScrollView>
          )}
          {carrera && carreras.length === 1 && (
            <View style={{ flexDirection: 'row', marginBottom: espacio.m }}><Insignia texto={nombreCarrera(carrera)} color={colores.marino} fondo={fondos.celeste} /></View>
          )}
          <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>
            Cuando figuran dos materias unidas con "y" (por ejemplo Física I y Física II), tenés que haber aprobado las dos, salvo que la "y" sea parte del nombre de una sola materia.
          </Text>
          <Campo etiqueta="Buscar materia" value={busqueda} onChangeText={setBusqueda} placeholder="Ej.: Cálculo, Física" autoCorrect={false} limpiable />
          {!grupos.length ? (
            <EstadoVacio icono="search-outline" titulo="No encontramos esa materia" texto="Probá con otra palabra. Solo figuran las materias que la facultad reconoce." />
          ) : (
            grupos.map((g) => (
              <View key={`${carrera}|${g.clave}`}>
                <Seccion>{`${tituloGrupo(tipo, g.origen, g.destino)} (${g.filas.length})`}</Seccion>
                <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
                  {g.filas.map((f, i) => {
                    const nivelO = etiquetaNivel(f.nivel_origen);
                    const nivelD = etiquetaNivel(f.nivel_destino);
                    return (
                      <View
                        key={f.id}
                        accessible
                        accessibilityLabel={[
                          `${f.materia_origen}${nivelO ? `, ${nivelO}` : ''}`,
                          `se reconoce como ${f.materia_destino}${nivelD ? `, ${nivelD}` : ''}`,
                          f.nota ?? '',
                        ].filter(Boolean).join('. ')}
                        style={{ paddingVertical: espacio.m, borderBottomWidth: i === g.filas.length - 1 ? 0 : 1, borderBottomColor: colores.linea }}
                      >
                        <Text style={[s.filaTitulo, { color: colores.marino }]}>{f.materia_origen}</Text>
                        {nivelO ? <Text style={s.filaDetalle}>{nivelO}</Text> : null}
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.s, marginVertical: 6 }}>
                          <Ionicons name="arrow-down" size={16} color={colores.azul} />
                          <Text style={[s.filaDetalle, { flex: 1 }]}>se reconoce como</Text>
                        </View>
                        <Text style={[s.filaTitulo, { color: colores.marino }]}>{f.materia_destino}</Text>
                        {nivelD ? <Text style={s.filaDetalle}>{nivelD}</Text> : null}
                        {f.nota ? <Text style={[s.filaDetalle, { marginTop: 6 }]}>{f.nota}</Text> : null}
                      </View>
                    );
                  })}
                </Tarjeta>
                <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>{`Fuente: ${g.fuentes.join('; ')}`}</Text>
              </View>
            ))
          )}
        </>
      )}

      {tipo === 'homologacion' && datos && !hay2026 && (
        <Mensaje
          tipo="info"
          texto="Del plan 2018 al 2026 todavía no hay una equivalencia oficial publicada por la FCQ para esta carrera: cuando salga, el CEQ la carga acá. Mientras tanto, consultá en Secretaría Académica."
        />
      )}
      <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>{`Fuente de esta definición: ${info.fuente}.`}</Text>
      </Cambia>
      <View style={{ height: espacio.xl }} />
    </Pantalla>
  );
}
