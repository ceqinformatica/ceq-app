import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { BarraSuperior, BotonFlotante, Campo, Cargando, Chip, EstadoVacio, Fila, Insignia, Pantalla, s, Segmentado, Seccion, Tarjeta } from '../../components/ui';
import { cargarHomologacionesAdmin } from '../../datos/homologaciones';
import { usarDatos } from '../../datos/usarDatos';
import { agruparHomologaciones, carrerasConDatos, nombreCarrera, soloTipo, tituloGrupo, TIPOS_HOMOLOGACION, type TipoHomologacion } from '../../lib/homologaciones';
import { colores, espacio, fondos } from '../../tema';
import { useTema } from '../../context/TemaProvider';
import { abrirPantalla, volverA } from '../../components/Transformacion';
import { Cambia } from '../../components/cambio';

const volver = () => volverA('/admin');

export default function HomologacionesAdmin() {
  useTema();
  const { datos, cargando, error, refrescando, recargar } = usarDatos(cargarHomologacionesAdmin, []);
  const [tipo, setTipo] = useState<TipoHomologacion>('homologacion');
  const [elegida, setElegida] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const info = TIPOS_HOMOLOGACION[tipo];

  const delTipo = useMemo(() => soloTipo(datos ?? [], tipo), [datos, tipo]);
  const carreras = useMemo(() => carrerasConDatos(delTipo), [delTipo]);
  const carrera = elegida && carreras.includes(elegida) ? elegida : carreras[0] ?? null;
  const grupos = useMemo(() => (carrera ? agruparHomologaciones(delTipo, carrera, busqueda, tipo) : []), [delTipo, carrera, busqueda, tipo]);
  const nueva = () => abrirPantalla(`/admin/homologacion?tipo=${tipo}${carrera ? `&carrera=${encodeURIComponent(carrera)}` : ''}`);
  const cuenta = (t: TipoHomologacion) => soloTipo(datos ?? [], t).length;

  return (
    <View style={{ flex: 1 }}>
      <Pantalla refrescando={refrescando} onRefrescar={recargar}>
        <BarraSuperior titulo="Homologación y convalidación" onVolver={volver} />
        <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>
          Son dos trámites distintos. Lo que cargues o cambies acá lo ven todos los estudiantes al instante.
        </Text>

        <Segmentado
          opciones={[
            { valor: 'homologacion', texto: `Homologación (${cuenta('homologacion')})` },
            { valor: 'convalidacion', texto: `Convalidación (${cuenta('convalidacion')})` },
          ]}
          valor={tipo}
          onCambio={(t) => { setTipo(t); setElegida(null); setBusqueda(''); }}
          estilo={{ marginBottom: espacio.m }}
        />

        <Cambia clave={`${tipo}|${carrera ?? ''}`}>
        <Tarjeta variante="celeste" estilo={{ marginBottom: espacio.l }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.s, marginBottom: espacio.s }}>
            <Ionicons name={info.icono} size={20} color={colores.marino} />
            <Text style={[s.filaTitulo, { color: colores.marino }]}>{info.titulo}</Text>
          </View>
          <Text style={s.filaDetalle}>{info.quees}</Text>
          <Text style={[s.filaDetalle, { marginTop: espacio.s }]}>
            {tipo === 'homologacion'
              ? 'Para cargar el plan 2018 a 2026, tocá + y poné plan de origen 2018 y plan de destino 2026, cuando la facultad publique la equivalencia.'
              : 'Cargá solo casos resueltos por la facultad, con la resolución como fuente.'}
          </Text>
        </Tarjeta>

        {cargando && !datos ? (
          <Cargando />
        ) : !delTipo.length ? (
          <EstadoVacio icono={info.icono} titulo={error ? 'No pudimos cargar la lista' : `Todavía no hay ${info.plural.toLowerCase()}`} texto={error ?? 'Cargá la primera con el botón +.'} accion={{ texto: `Nueva ${info.titulo.toLowerCase()}`, onPress: nueva }} />
        ) : (
          <>
            {carreras.length > 1 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espacio.s, paddingBottom: espacio.m }}>
                {carreras.map((c) => <Chip key={c} texto={nombreCarrera(c)} elegido={carrera === c} onPress={() => setElegida(c)} />)}
              </ScrollView>
            )}
            <Campo etiqueta="Buscar" value={busqueda} onChangeText={setBusqueda} placeholder="Nombre de la materia" autoCorrect={false} limpiable />
            {!grupos.length ? (
              <EstadoVacio icono="search-outline" titulo="No encontramos esa materia" texto="Probá con otra palabra." />
            ) : (
              grupos.map((g) => (
                <View key={g.clave}>
                  <Seccion>{`${tituloGrupo(tipo, g.origen, g.destino)} (${g.filas.length})`}</Seccion>
                  <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
                    {g.filas.map((f, i) => (
                      <Fila
                        key={f.id}
                        icono="swap-horizontal-outline"
                        titulo={f.materia_origen}
                        detalle={`se reconoce como ${f.materia_destino}`}
                        derecha={f.publicado ? undefined : <Insignia texto="Oculta" color={colores.gris} fondo={fondos.grisFondo} icono="eye-off-outline" />}
                        onPress={() => abrirPantalla(`/admin/homologacion?id=${f.id}`)}
                        ultima={i === g.filas.length - 1}
                      />
                    ))}
                  </Tarjeta>
                </View>
              ))
            )}
          </>
        )}
        </Cambia>
        <View style={{ height: 72 }} />
      </Pantalla>
      <BotonFlotante etiqueta={`Nueva ${info.titulo.toLowerCase()}`} onPress={nueva} />
    </View>
  );
}
