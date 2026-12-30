import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { AvisoSinConexion, BarraSuperior, Boton, Campo, Cargando, Chip, EstadoVacio, Mensaje, Pantalla, s, Seccion, Tarjeta } from '../components/ui';
import { cargarHomologaciones, cargarPlanDestino } from '../datos/homologaciones';
import { usarDatos } from '../datos/usarDatos';
import { buscarEnTabla, calcularCambioPlan, paresDisponibles } from '../lib/cambio-plan';
import { carrerasConDatos, nombreCarrera, soloHomologaciones } from '../lib/homologaciones';
import { colores, espacio } from '../tema';
import { useTema } from '../context/TemaProvider';
import { volverA } from '../components/Transformacion';
import { Cambia } from '../components/cambio';

const volver = () => volverA('/homologaciones');

export default function CambioDePlan() {
  useTema();
  const { datos, cargando, error, refrescando, recargar, sinConexion } = usarDatos(cargarHomologaciones, [], { cache: 'homologaciones' });
  const [elegida, setElegida] = useState<string | null>(null);
  const [parElegido, setParElegido] = useState<string | null>(null);
  const [marcadas, setMarcadas] = useState<string[]>([]);
  const [propias, setPropias] = useState<string[]>([]);
  const [texto, setTexto] = useState('');
  const [plan, setPlan] = useState<{ materias: { id: string; nombre: string; semestre: number; optativa: boolean }[]; prerrequisitos: { materiaId: string; requiereId: string }[]; hay: boolean } | null>(null);
  const [falloPlan, setFalloPlan] = useState(false);
  const [reintento, setReintento] = useState(0);

  // La convalidación (materias de otra facultad) no es un cambio de plan: acá solo cuentan las homologaciones.
  const homologaciones = useMemo(() => soloHomologaciones(datos ?? []), [datos]);
  const carreras = useMemo(() => carrerasConDatos(homologaciones), [homologaciones]);
  const carrera = elegida && carreras.includes(elegida) ? elegida : carreras[0] ?? null;
  const pares = useMemo(() => (carrera ? paresDisponibles(homologaciones, carrera) : []), [homologaciones, carrera]);
  const par = pares.find((p) => `${p.origen}>${p.destino}` === parElegido) ?? pares[0] ?? null;
  const filas = useMemo(() => homologaciones.filter((h) => h.carrera === carrera && par && h.plan_origen === par.origen && h.plan_destino === par.destino), [homologaciones, carrera, par]);
  const materiasOrigen = useMemo(() => [...new Set(filas.map((f) => f.materia_origen))], [filas]);
  const hay2026 = useMemo(() => pares.some((p) => p.origen === '2018' && p.destino === '2026'), [pares]);

  useEffect(() => {
    setMarcadas([]);
    setPropias([]);
  }, [carrera, par?.origen, par?.destino]);

  useEffect(() => {
    setPlan(null);
    setFalloPlan(false);
    if (!carrera || !par) return;
    let vivo = true;
    cargarPlanDestino(carrera, par.destino).then((p) => { if (vivo) setPlan(p); }).catch(() => { if (vivo) setFalloPlan(true); });
    return () => { vivo = false; };
  }, [carrera, par?.origen, par?.destino, reintento]);

  const resultado = useMemo(
    () => calcularCambioPlan(filas, marcadas, propias, { materias: plan?.materias ?? [], prerrequisitos: plan?.prerrequisitos ?? [] }),
    [filas, marcadas, propias, plan],
  );
  const alternar = (m: string) => setMarcadas((v) => (v.includes(m) ? v.filter((x) => x !== m) : [...v, m]));
  const agregar = () => {
    const t = texto.trim().replace(/\s+/g, ' ').slice(0, 120);
    setTexto('');
    if (!t) return;
    // Si es una materia de la lista, se marca en la lista en vez de guardarla como "otra".
    const b = buscarEnTabla(t, filas);
    if (b.tipo === 'exacta') {
      setMarcadas((v) => (v.includes(b.fila) ? v : [...v, b.fila]));
      return;
    }
    if (!propias.includes(t) && propias.length < 40) setPropias([...propias, t]);
  };

  return (
    <Pantalla refrescando={refrescando} onRefrescar={recargar}>
      <BarraSuperior titulo="Si me cambio de plan" onVolver={volver} />
      <AvisoSinConexion texto={sinConexion && datos ? error : null} />
      <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>
        Marcá las materias que aprobaste en tu plan actual. La app usa solo las equivalencias oficiales publicadas y te muestra qué te reconocen y qué materias del plan nuevo podrías cursar. Es una guía: la confirmación es de Secretaría Académica.
      </Text>
      <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>
        Cuando una fila une dos materias con "y" (por ejemplo Física I y Física II), marcala solo si aprobaste las dos, salvo que la "y" sea parte del nombre de una sola materia.
      </Text>

      {cargando && !datos ? (
        <Cargando />
      ) : !homologaciones.length ? (
        <EstadoVacio icono="swap-horizontal-outline" titulo={error ? 'No pudimos cargar las equivalencias' : 'Todavía no hay equivalencias publicadas'} texto={error ?? 'El CEQ las va a ir publicando.'} />
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espacio.s, paddingBottom: espacio.m }}>
            {carreras.map((c) => <Chip key={c} texto={nombreCarrera(c)} elegido={carrera === c} onPress={() => { setElegida(c); setParElegido(null); }} />)}
          </ScrollView>
          {pares.length > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espacio.s, paddingBottom: espacio.m }}>
              {pares.map((p) => <Chip key={`${p.origen}>${p.destino}`} texto={`Plan ${p.origen} a ${p.destino}`} elegido={par?.origen === p.origen && par?.destino === p.destino} onPress={() => setParElegido(`${p.origen}>${p.destino}`)} />)}
            </ScrollView>
          )}
          <Cambia clave={`${carrera ?? ''}|${par?.origen ?? ''}|${par?.destino ?? ''}`}>
          {carrera && !hay2026 && (
            <Mensaje tipo="info" texto="Del plan 2018 al 2026 todavía no hay una equivalencia oficial publicada para esta carrera, así que no se puede calcular. Consultá en Secretaría Académica." />
          )}

          {par && (
            <>
              <Seccion>{`Materias aprobadas del plan ${par.origen}`}</Seccion>
              <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
                {materiasOrigen.map((m, i) => {
                  const on = marcadas.includes(m);
                  return (
                    <Pressable
                      key={m}
                      onPress={() => alternar(m)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on }}
                      accessibilityLabel={m}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.m, paddingVertical: espacio.m, borderBottomWidth: i === materiasOrigen.length - 1 ? 0 : 1, borderBottomColor: colores.linea }}
                    >
                      <Ionicons name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? colores.azul : colores.gris} />
                      <Text style={[s.filaTitulo, { flex: 1, color: colores.marino }]}>{m}</Text>
                    </Pressable>
                  );
                })}
              </Tarjeta>

              <Seccion>Otras materias que aprobaste</Seccion>
              <Campo etiqueta="Materia que no encontrás en la lista" value={texto} onChangeText={setTexto} placeholder="Ej.: Taller de Escritura" autoCorrect={false} onSubmitEditing={agregar} returnKeyType="done" />
              <Boton texto="Agregar" variante="suave" icono="add" onPress={agregar} deshabilitado={!texto.trim()} />
              {propias.map((p) => (
                <View key={p} style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.s, paddingVertical: espacio.s }}>
                  <Text style={[s.filaDetalle, { flex: 1 }]}>{p}</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Quitar ${p}`} onPress={() => setPropias(propias.filter((x) => x !== p))} hitSlop={14}>
                    <Ionicons name="close-circle" size={20} color={colores.gris} />
                  </Pressable>
                </View>
              ))}

              {(marcadas.length > 0 || propias.length > 0) && (
                <>
                  <Seccion>{`Te reconocen en el plan ${par.destino} (${resultado.reconocidas.length})`}</Seccion>
                  {resultado.reconocidas.length ? (
                    <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
                      {resultado.reconocidas.map((r, i) => (
                        <View key={`${r.origen}>${r.destino}`} style={{ paddingVertical: espacio.m, borderBottomWidth: i === resultado.reconocidas.length - 1 ? 0 : 1, borderBottomColor: colores.linea }}>
                          <Text style={s.filaDetalle}>{r.origen}</Text>
                          <Text style={[s.filaTitulo, { color: colores.marino }]}>{r.destino}</Text>
                          {r.nota ? <Text style={[s.filaDetalle, { marginTop: 4 }]}>{r.nota}</Text> : null}
                        </View>
                      ))}
                    </Tarjeta>
                  ) : (
                    <Text style={s.filaDetalle}>{marcadas.length ? 'No hay reconocimientos para lo que marcaste.' : 'Todavía no marcaste ninguna materia de la lista.'}</Text>
                  )}

                  <Seccion>{`Podrías cursar en el plan ${par.destino}${plan?.hay ? ` (${resultado.habilitadas.length})` : ''}`}</Seccion>
                  {falloPlan ? (
                    <>
                      <Mensaje tipo="error" texto="No pudimos cargar la malla del plan nuevo. Revisá tu conexión." />
                      <Boton texto="Reintentar" variante="suave" icono="refresh" onPress={() => setReintento((n) => n + 1)} />
                    </>
                  ) : !plan ? (
                    <Cargando />
                  ) : !plan.hay ? (
                    <Text style={s.filaDetalle}>La malla del plan {par.destino} de esta carrera todavía no está cargada en la app, así que no se pueden calcular las habilitadas. Consultá en Secretaría Académica.</Text>
                  ) : resultado.habilitadas.length ? (
                    <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
                      {resultado.habilitadas.map((m, i) => (
                        <View key={m.id} style={{ paddingVertical: espacio.m, borderBottomWidth: i === resultado.habilitadas.length - 1 ? 0 : 1, borderBottomColor: colores.linea }}>
                          <Text style={s.filaDetalle}>{`Nivel ${m.semestre}${m.optativa ? ' - Optativa' : ''}`}</Text>
                          <Text style={[s.filaTitulo, { color: colores.marino }]}>{m.nombre}</Text>
                        </View>
                      ))}
                    </Tarjeta>
                  ) : (
                    <Text style={s.filaDetalle}>Con lo que marcaste no se completan las correlativas de ninguna materia nueva.</Text>
                  )}
                  {plan?.hay && (
                    <Text style={[s.filaDetalle, { marginTop: espacio.s }]}>
                      {`Se calcula solo por correlativas: el reglamento, los cupos y las optativas exigidas también cuentan. ${resultado.sinCorrelativas.length ? `No se listan las materias que no tienen correlativas, que se pueden cursar igual: ${resultado.sinCorrelativas.map((m) => (m.optativa ? `${m.nombre} (optativa)` : m.nombre)).join(', ')}.` : ''}`}
                    </Text>
                  )}
                  {plan?.hay && resultado.sinEmparejar.length > 0 && (
                    <Mensaje tipo="info" texto={`No pudimos emparejar con la malla cargada: ${resultado.sinEmparejar.join(', ')}. Pueden habilitar otras materias que acá no se ven.`} />
                  )}

                  {resultado.enFilaCompuesta.filter((c) => !marcadas.includes(c.fila)).map((c) => (
                    <Mensaje key={c.escrita} tipo="info" texto={`"${c.escrita}" aparece en la tabla como "${c.fila}". Se reconoce solo si aprobaste todo lo que dice esa fila: si es así, marcala en la lista de arriba.`} />
                  ))}
                  {resultado.sinEquivalencia.length > 0 && (
                    <>
                      <Seccion>{`No las encontramos en la tabla (${resultado.sinEquivalencia.length})`}</Seccion>
                      <Mensaje tipo="info" texto={`No encontramos con ese nombre: ${resultado.sinEquivalencia.join('; ')}. Revisá la lista de arriba por si figura con otro nombre; si no, no hay equivalencia publicada y conviene consultar en Secretaría Académica.`} />
                    </>
                  )}
                  <Text style={[s.filaDetalle, { marginTop: espacio.m }]}>{`Fuente: ${[...new Set(filas.map((f) => f.fuente))].join('; ')}`}</Text>
                </>
              )}
            </>
          )}
          </Cambia>
        </>
      )}
      <View style={{ height: espacio.xl }} />
    </Pantalla>
  );
}
