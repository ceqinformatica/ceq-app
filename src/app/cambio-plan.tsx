import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { AvisoSinConexion, BarraSuperior, Boton, Campo, Cargando, Chip, EstadoVacio, Mensaje, Pantalla, s, Seccion, Tarjeta } from '../components/ui';
import { cargarHomologaciones, cargarPlanDestino } from '../datos/homologaciones';
import { usarDatos } from '../datos/usarDatos';
import { calcularCambioPlan, paresDisponibles } from '../lib/cambio-plan';
import { carrerasConDatos, nombreCarrera } from '../lib/homologaciones';
import { colores, espacio } from '../tema';
import { useTema } from '../context/TemaProvider';

const volver = () => (router.canGoBack() ? router.back() : router.replace('/homologaciones'));

export default function CambioDePlan() {
  useTema();
  const { datos, cargando, error, refrescando, recargar, sinConexion } = usarDatos(cargarHomologaciones, [], { cache: 'homologaciones' });
  const [elegida, setElegida] = useState<string | null>(null);
  const [parElegido, setParElegido] = useState<string | null>(null);
  const [marcadas, setMarcadas] = useState<string[]>([]);
  const [propias, setPropias] = useState<string[]>([]);
  const [texto, setTexto] = useState('');
  const [plan, setPlan] = useState<{ materias: { id: string; nombre: string; semestre: number }[]; prerrequisitos: { materiaId: string; requiereId: string }[]; hay: boolean } | null>(null);

  const carreras = useMemo(() => carrerasConDatos(datos ?? []), [datos]);
  const carrera = elegida && carreras.includes(elegida) ? elegida : carreras[0] ?? null;
  const pares = useMemo(() => (carrera ? paresDisponibles(datos ?? [], carrera) : []), [datos, carrera]);
  const par = pares.find((p) => `${p.origen}>${p.destino}` === parElegido) ?? pares[0] ?? null;
  const filas = useMemo(() => (datos ?? []).filter((h) => h.carrera === carrera && par && h.plan_origen === par.origen && h.plan_destino === par.destino), [datos, carrera, par]);
  const materiasOrigen = useMemo(() => [...new Set(filas.map((f) => f.materia_origen))], [filas]);
  const hay2026 = useMemo(() => pares.some((p) => p.origen === '2018' && p.destino === '2026'), [pares]);

  useEffect(() => {
    setMarcadas([]);
    setPropias([]);
    setPlan(null);
    if (!carrera || !par) return;
    let vivo = true;
    cargarPlanDestino(carrera, par.destino).then((p) => { if (vivo) setPlan(p); }).catch(() => { if (vivo) setPlan({ materias: [], prerrequisitos: [], hay: false }); });
    return () => { vivo = false; };
  }, [carrera, par?.origen, par?.destino]);

  const resultado = useMemo(
    () => calcularCambioPlan(filas, marcadas, propias, { materias: plan?.materias ?? [], prerrequisitos: plan?.prerrequisitos ?? [] }),
    [filas, marcadas, propias, plan],
  );
  const alternar = (m: string) => setMarcadas((v) => (v.includes(m) ? v.filter((x) => x !== m) : [...v, m]));
  const agregar = () => {
    const t = texto.trim().replace(/\s+/g, ' ').slice(0, 120);
    if (t && !propias.includes(t) && propias.length < 40) setPropias([...propias, t]);
    setTexto('');
  };

  return (
    <Pantalla refrescando={refrescando} onRefrescar={recargar}>
      <BarraSuperior titulo="Si me cambio de plan" onVolver={volver} />
      <AvisoSinConexion texto={sinConexion && datos ? error : null} />
      <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>
        Marcá las materias que aprobaste en tu plan actual. La app usa solo las equivalencias oficiales publicadas y te muestra qué te reconocen y qué materias del plan nuevo podrías cursar. Es una guía: la confirmación es de Secretaría Académica.
      </Text>

      {cargando && !datos ? (
        <Cargando />
      ) : !datos?.length ? (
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
              <Campo etiqueta="Materia que no está en la lista" value={texto} onChangeText={setTexto} placeholder="Ej.: Taller de Escritura" autoCorrect={false} onSubmitEditing={agregar} returnKeyType="done" />
              <Boton texto="Agregar" variante="suave" icono="add" onPress={agregar} deshabilitado={!texto.trim()} />
              {propias.map((p) => (
                <View key={p} style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.s, paddingVertical: espacio.s }}>
                  <Text style={[s.filaDetalle, { flex: 1 }]}>{p}</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Quitar ${p}`} onPress={() => setPropias(propias.filter((x) => x !== p))} hitSlop={10}>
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
                    <Text style={s.filaDetalle}>Ninguna de las que marcaste figura en la tabla oficial.</Text>
                  )}

                  <Seccion>{`Podrías cursar en el plan ${par.destino} (${resultado.habilitadas.length})`}</Seccion>
                  {!plan ? (
                    <Cargando />
                  ) : !plan.hay ? (
                    <Text style={s.filaDetalle}>La malla del plan {par.destino} de esta carrera todavía no está cargada en la app, así que no se pueden calcular las habilitadas. Consultá en Secretaría Académica.</Text>
                  ) : resultado.habilitadas.length ? (
                    <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
                      {resultado.habilitadas.map((m, i) => (
                        <View key={m.id} style={{ paddingVertical: espacio.m, borderBottomWidth: i === resultado.habilitadas.length - 1 ? 0 : 1, borderBottomColor: colores.linea }}>
                          <Text style={s.filaDetalle}>{`Nivel ${m.semestre}`}</Text>
                          <Text style={[s.filaTitulo, { color: colores.marino }]}>{m.nombre}</Text>
                        </View>
                      ))}
                    </Tarjeta>
                  ) : (
                    <Text style={s.filaDetalle}>Con lo que marcaste no se completan las correlativas de ninguna materia nueva. Es solo por correlativas: el reglamento y los cupos también cuentan.</Text>
                  )}
                  {resultado.sinEmparejar.length > 0 && (
                    <Mensaje tipo="info" texto={`No pudimos emparejar con la malla cargada: ${resultado.sinEmparejar.join(', ')}. Pueden habilitar otras materias que acá no se ven.`} />
                  )}

                  {resultado.sinEquivalencia.length > 0 && (
                    <>
                      <Seccion>{`Sin equivalencia publicada (${resultado.sinEquivalencia.length})`}</Seccion>
                      <Mensaje tipo="info" texto={`No figuran en la tabla oficial: ${resultado.sinEquivalencia.join('; ')}. Podrían no reconocerse; consultá en Secretaría Académica antes de decidir.`} />
                    </>
                  )}
                  <Text style={[s.filaDetalle, { marginTop: espacio.m }]}>{`Fuente: ${[...new Set(filas.map((f) => f.fuente))].join('; ')}`}</Text>
                </>
              )}
            </>
          )}
        </>
      )}
      <View style={{ height: espacio.xl }} />
    </Pantalla>
  );
}
