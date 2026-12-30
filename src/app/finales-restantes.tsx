import { useMemo } from 'react';
import { Text, View } from 'react-native';
import { EnlaceGlosario } from '../components/Glosario';
import { Grilla } from '../components/disposicion';
import { AvisoSinConexion, BarraSuperior, Cargando, EstadoVacio, Insignia, Mensaje, Pantalla, s, Tarjeta } from '../components/ui';
import { useSesion } from '../context/SesionProvider';
import { useTema } from '../context/TemaProvider';
import { cargarMalla } from '../datos/academico';
import { usarDatos } from '../datos/usarDatos';
import { LLAMADOS_POR_MATERIA } from '../lib/finales';
import { resumenFinales, type FinalesDeMateria } from '../lib/resumen-finales';
import { colores, espacio, fondos, fuentes } from '../tema';
import { abrirPantalla, volverA } from '../components/Transformacion';
import { Nombre } from '../components/toque';

const volver = () => volverA('/carrera');

/** Texto corto de lo que le queda a una materia. */
const detalle = (f: FinalesDeMateria) =>
  f.debeRecursar ? 'Tuviste 3 aplazos: tenés que volver a cursarla.'
    : f.restantes == null ? 'Falta ubicar un final (semestre y llamado) para calcularlo.'
      : f.restantes === 0 ? 'Usaste los 3 finales.'
        : f.usados === 0 ? 'Todavía no rendiste ningún final.'
          : `Usaste ${f.usados} de ${LLAMADOS_POR_MATERIA}${f.aplazos ? ` (${f.aplazos} ${f.aplazos === 1 ? 'aplazo' : 'aplazos'})` : ''}.`;

/** Vista general: cuántos de los 3 finales le quedan en cada materia que todavía no aprobó. */
export default function FinalesRestantes() {
  useTema();
  const { perfil } = useSesion();
  const planId = perfil?.plan_id ?? '';
  const { datos: malla, cargando, error, refrescando, recargar, sinConexion } = usarDatos(() => cargarMalla(planId, perfil?.carrera_id), [planId, perfil?.carrera_id], { cache: `malla:${planId}` });
  const r = useMemo(() => (malla ? resumenFinales(malla.materias, malla.estados, malla.finalesBrutos ?? []) : null), [malla]);

  if (cargando && !malla) return <Pantalla><BarraSuperior titulo="Finales que me quedan" onVolver={volver} /><Cargando texto="Contando tus finales…" /></Pantalla>;
  // Datos guardados de antes de esta versión no traen los finales: se esperan los nuevos en vez de mostrar "3 de 3" falso.
  if (malla && malla.finalesBrutos === undefined) {
    return <Pantalla><BarraSuperior titulo="Finales que me quedan" onVolver={volver} /><AvisoSinConexion texto={sinConexion ? error : null} /><Cargando texto="Actualizando tus datos…" /></Pantalla>;
  }
  if (!malla || !r) {
    return (
      <Pantalla>
        <BarraSuperior titulo="Finales que me quedan" onVolver={volver} />
        <EstadoVacio icono="cloud-offline-outline" titulo="No pudimos cargar tus datos" texto={error ?? undefined} accion={{ texto: 'Reintentar', onPress: recargar }} />
      </Pantalla>
    );
  }

  return (
    <Pantalla refrescando={refrescando} onRefrescar={recargar}>
      <BarraSuperior titulo="Finales que me quedan" onVolver={volver} />
      <AvisoSinConexion texto={sinConexion ? error : null} />
      {r.materias.length === 0 ? (
        <EstadoVacio icono="school-outline" titulo="Todavía no tenés finales por rendir" texto='Cuando firmes una materia o cargues un final, vas a ver acá cuántos te quedan de los 3 que tenés por materia.' />
      ) : (
        <>
          <Tarjeta variante="marino">
            <Text style={[s.etiqueta, { color: colores.blanco }]}>Materias por rendir</Text>
            <Text style={{ fontFamily: fuentes.bold, fontSize: 44, lineHeight: 52, color: colores.blanco }} accessibilityLabel={`${r.materias.length} materias por rendir`}>{r.materias.length}</Text>
            <Text style={[s.filaDetalle, { color: colores.blanco }]}>
              {r.porRecursar > 0
                ? `Tenés que volver a cursar ${r.porRecursar} ${r.porRecursar === 1 ? 'materia' : 'materias'}.`
                : `Te quedan ${r.totalRestantes} ${r.totalRestantes === 1 ? 'final disponible' : 'finales disponibles'} en total.`}
            </Text>
          </Tarjeta>
          {r.sinCalcular > 0 && (
            <Mensaje tipo="info" texto={`En ${r.sinCalcular} ${r.sinCalcular === 1 ? 'materia' : 'materias'} falta ubicar un final (semestre y llamado). Entrá a la materia, tocá el final en el historial y elegí cuándo lo rendiste.`} />
          )}
          <Grilla>
            {r.materias.map((f) => (
              <Tarjeta key={f.materiaId} onPress={() => abrirPantalla(`/materia/${f.materiaId}?vista=finales`)} etiqueta={`${f.nombre}: ${f.debeRecursar ? 'hay que recursar' : f.restantes == null ? 'sin calcular' : `${f.restantes} de ${LLAMADOS_POR_MATERIA} finales disponibles`}`}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.s }}>
                  <View style={{ flex: 1 }}>
                    <Nombre style={[s.filaTitulo, { fontSize: 17, color: colores.texto }]}>{f.nombre}</Nombre>
                    <Text style={[s.filaDetalle, { marginTop: 2 }]}>{detalle(f)}</Text>
                  </View>
                  {f.esperaNota ? <Insignia texto="Esperás nota" /> : null}
                  <Text style={{ fontFamily: fuentes.bold, fontSize: 28, color: f.debeRecursar || f.restantes === 0 ? colores.rojo : colores.texto }}>
                    {f.debeRecursar ? '0' : f.restantes ?? '?'}
                    <Text style={{ fontFamily: fuentes.regular, fontSize: 14, color: colores.textoSuave }}> de {LLAMADOS_POR_MATERIA}</Text>
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', gap: espacio.xs, marginTop: espacio.s }}>
                  {Array.from({ length: LLAMADOS_POR_MATERIA }, (_, i) => (
                    <View key={i} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: i < f.usados ? colores.marino : fondos.relleno }} />
                  ))}
                </View>
              </Tarjeta>
            ))}
          </Grilla>
        </>
      )}
      <EnlaceGlosario texto="¿Qué es un final disponible?" />
    </Pantalla>
  );
}
