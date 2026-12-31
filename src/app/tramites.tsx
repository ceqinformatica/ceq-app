import { funcionActiva } from '../lib/ajustes-app';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { AvisoSinConexion, BarraSuperior, Campo, Cargando, Chip, EstadoVacio, Fila, Mensaje, Pantalla, Seccion, Tarjeta } from '../components/ui';
import { cargarTramites } from '../datos/tramites';
import { usarDatos } from '../datos/usarDatos';
import { agruparPorCategoria, filtrarTramites } from '../lib/tramites';
import { espacio } from '../tema';
import { useTema } from '../context/TemaProvider';
import { abrirPantalla, volverA, irA } from '../components/Transformacion';
import { Cambia } from '../components/cambio';

const volver = () => volverA('/ceq');

export default function Tramites() {
  useTema();
  const { datos, cargando, error, refrescando, recargar, sinConexion } = usarDatos(cargarTramites, [], { cache: 'tramites' });
  const [busqueda, setBusqueda] = useState('');
  const [categoria, setCategoria] = useState<string | null>(null);

  const categorias = useMemo(() => agruparPorCategoria(datos ?? []).map((g) => g.categoria), [datos]);
  const grupos = useMemo(() => agruparPorCategoria(filtrarTramites(datos ?? [], busqueda, categoria)), [datos, busqueda, categoria]);

  return (
    <Pantalla refrescando={refrescando} onRefrescar={recargar}>
      <BarraSuperior titulo="Trámites de la FCQ" onVolver={volver} />
      <AvisoSinConexion texto={sinConexion && datos ? error : null} />
      <Campo
        etiqueta="Buscar"
        value={busqueda}
        onChangeText={setBusqueda}
        placeholder="Ej.: certificado, final, beca"
        returnKeyType="search"
        autoCorrect={false}
        limpiable
      />
      {categorias.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espacio.s, paddingBottom: espacio.m }}>
          <Chip texto="Todos" elegido={categoria == null} onPress={() => setCategoria(null)} />
          {categorias.map((c) => <Chip key={c} texto={c} elegido={categoria === c} onPress={() => setCategoria(categoria === c ? null : c)} />)}
        </ScrollView>
      )}

      <Cambia clave={categoria}>
      {cargando && !datos ? (
        <Cargando />
      ) : !datos?.length ? (
        <EstadoVacio icono="document-text-outline" titulo={error ? 'No pudimos cargar los trámites' : 'Todavía no hay trámites cargados'} texto={error ?? undefined} />
      ) : !grupos.length ? (
        <EstadoVacio icono="search-outline" titulo="No encontramos ese trámite" texto={funcionActiva('sugerencias') ? 'Probá con otra palabra o mandanos tu consulta al CEQ.' : 'Probá con otra palabra.'} accion={funcionActiva('sugerencias') ? { texto: 'Ir a Sugerencias', onPress: () => irA({ pathname: '/ceq', params: { sugerir: '1' } }, 'navigate') } : undefined} />
      ) : (
        grupos.map((g) => (
          <View key={`${categoria ?? 'todos'}|${g.categoria}`}>
            <Seccion>{g.categoria}</Seccion>
            <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
              {g.tramites.map((t, i) => (
                <Fila
                  key={t.id}
                  icono="document-text-outline"
                  titulo={t.nombre}
                  detalle={t.descripcion ?? undefined}
                  onPress={() => abrirPantalla(`/tramite/${t.id}`)}
                  ultima={i === g.tramites.length - 1}
                />
              ))}
            </Tarjeta>
          </View>
        ))
      )}
      </Cambia>

      <Mensaje
        tipo="info"
        texto="Datos sacados de qui.una.py (formularios, calendario académico y reglamentos). Las fechas y aranceles cambian cada año: ante la duda, confirmá en la Mesa de Entrada o la Dirección Académica."
      />
      <View style={{ height: espacio.xl }} />
    </Pantalla>
  );
}
