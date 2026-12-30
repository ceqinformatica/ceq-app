import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { FormRegla, Interruptor } from '../../components/admin-catalogo';
import { BarraSuperior, Boton, BotonFlotante, Campo, Cargando, Fila, Hoja, Insignia, Mensaje, Pantalla, s, Segmentado, Seccion, Tarjeta } from '../../components/ui';
import { borrarGrupo, borrarPlan, cargarPlanAdmin, guardarGrupo, guardarPlan, guardarReglaPlan, type PlanAdmin } from '../../datos/catalogo-admin';
import { usarDatos } from '../../datos/usarDatos';
import { aNumero, formularioDeRegla, resumenHoras, validarPlan, validarRegla, type FormularioPlan, type FormularioRegla } from '../../lib/catalogo-admin';
import { textoError } from '../../lib/errores';
import type { GrupoOptativasDb } from '../../lib/tipos-db';
import { colores, espacio, fondos } from '../../tema';
import { useTema } from '../../context/TemaProvider';
import { useCuenta } from '../../components/useCuenta';
import { abrirPantalla, volverA } from '../../components/Transformacion';

const volver = (carreraId?: string) => () => volverA(carreraId ? `/admin/carrera?id=${carreraId}` : '/admin/carreras');

export default function EditarPlan() {
  useTema();
  const { id, carrera } = useLocalSearchParams<{ id?: string; carrera?: string }>();
  const { datos, cargando, error: errorCarga, recargar } = usarDatos<PlanAdmin | null>(() => (id ? cargarPlanAdmin(id) : Promise.resolve(null)), [id]);
  const carreraId = datos?.plan.carrera_id ?? carrera;
  if (id && cargando && !datos) return <Pantalla><BarraSuperior titulo="Plan" onVolver={volver(carreraId)} /><Cargando /></Pantalla>;
  if (id && !datos) return <Pantalla><BarraSuperior titulo="Plan" onVolver={volver(carreraId)} /><Mensaje texto={errorCarga ?? 'Este plan ya no existe.'} /></Pantalla>;
  return <Formulario datos={datos} carreraId={carreraId} recargar={recargar} />;
}

function Formulario({ datos, carreraId, recargar }: { datos: PlanAdmin | null; carreraId?: string; recargar: () => void }) {
  const miCuenta = useCuenta();
  const plan = datos?.plan ?? null;
  const [f, setF] = useState<FormularioPlan>({ nombre: '', anio: '', vigente: true, unidad: 'materias' });
  const [guardando, setGuardando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [confirmarGrupo, setConfirmarGrupo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hojaRegla, setHojaRegla] = useState(false);
  const [grupo, setGrupo] = useState<{ id: string | null; nombre: string; cantidad: string } | null>(null);
  const reglaPlan = useMemo(() => datos?.reglas.find((r) => r.materia_id == null) ?? null, [datos]);
  const [fr, setFr] = useState<FormularioRegla>(() => formularioDeRegla(reglaPlan, null));
  const [conLabRegla, setConLabRegla] = useState(true);

  useEffect(() => {
    if (!plan) return;
    setF({ nombre: plan.nombre, anio: plan.anio == null ? '' : String(plan.anio), vigente: plan.vigente, unidad: plan.unidad_avance });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan?.id]);

  const niveles = useMemo(() => {
    const por = new Map<number, NonNullable<typeof datos>['materias']>();
    for (const m of datos?.materias ?? []) por.set(m.semestre, [...(por.get(m.semestre) ?? []), m]);
    return [...por.entries()].sort((a, b) => a[0] - b[0]);
  }, [datos]);
  const nombreGrupo = (gid: string | null) => datos?.grupos.find((g) => g.id === gid)?.nombre;

  const guardar = async () => {
    setError(null);
    const r = validarPlan(f);
    if ('error' in r) return setError(r.error);
    if (!carreraId) return setError('Falta la carrera.');
    setGuardando(true);
    try {
      const nuevo = await guardarPlan(miCuenta, plan?.id ?? null, carreraId, r.plan);
      if (plan) recargar();
      else router.replace(`/admin/plan?id=${nuevo}`);
    } catch (e) {
      setError(textoError(e, 'No se pudo guardar.'));
    } finally {
      setGuardando(false);
    }
  };

  const guardarRegla = async () => {
    if (!plan) return;
    const r = validarRegla(fr, conLabRegla);
    if ('error' in r) return setError(r.error);
    setGuardando(true);
    try {
      await guardarReglaPlan(miCuenta, plan.id, r.regla);
      setHojaRegla(false);
      setError(null);
      recargar();
    } catch (e) {
      setError(textoError(e, 'No se pudo guardar la regla.'));
    } finally {
      setGuardando(false);
    }
  };

  const guardarElGrupo = async () => {
    if (!plan || !grupo) return;
    const cant = aNumero(grupo.cantidad);
    if (!grupo.nombre.trim()) return setError('Escribí el nombre del grupo.');
    if (cant == null || !Number.isInteger(cant) || cant < 0) return setError('La cantidad exigida tiene que ser un número entero.');
    setGuardando(true);
    try {
      await guardarGrupo(miCuenta, grupo.id, plan.id, { nombre: grupo.nombre.trim(), cantidad_exigida: cant });
      setGrupo(null);
      setError(null);
      recargar();
    } catch (e) {
      setError(textoError(e, 'No se pudo guardar el grupo.'));
    } finally {
      setGuardando(false);
    }
  };

  const borrarElGrupo = async (g: GrupoOptativasDb) => {
    if (!confirmarGrupo) return setConfirmarGrupo(true);
    setGuardando(true);
    try {
      await borrarGrupo(miCuenta, g.id);
      setConfirmarGrupo(false);
      setGrupo(null);
      recargar();
    } catch (e) {
      setError(textoError(e, 'No se pudo borrar el grupo.'));
    } finally {
      setGuardando(false);
    }
  };

  const borrar = async () => {
    if (!plan) return;
    if (!confirmar) return setConfirmar(true);
    setGuardando(true);
    try {
      await borrarPlan(miCuenta, plan.id);
      volver(carreraId)();
    } catch (e) {
      setError(textoError(e, 'No se pudo borrar.'));
      setConfirmar(false);
      setGuardando(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Pantalla>
        <BarraSuperior titulo={plan ? plan.nombre : 'Nuevo plan'} onVolver={volver(carreraId)} />
        {datos?.carrera && <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>{datos.carrera.nombre}</Text>}
        <Campo etiqueta="Nombre del plan" value={f.nombre} onChangeText={(nombre) => setF({ ...f, nombre })} placeholder="Ej.: Plan 2026" />
        <Campo etiqueta="Año" value={f.anio} onChangeText={(anio) => setF({ ...f, anio })} keyboardType="number-pad" placeholder="2026" />
        <Text style={[s.etiqueta, { marginBottom: espacio.s }]}>El avance de la carrera se mide por</Text>
        <Segmentado
          opciones={[{ valor: 'materias', texto: 'Materias' }, { valor: 'creditos', texto: 'Créditos' }, { valor: 'horas', texto: 'Horas' }]}
          valor={f.unidad}
          onCambio={(unidad) => setF({ ...f, unidad })}
          estilo={{ marginBottom: espacio.m }}
        />
        <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
          <Interruptor valor={f.vigente} onCambio={(vigente) => setF({ ...f, vigente })} titulo="Plan vigente" detalle="Apagalo para esconderlo de quienes eligen plan." />
        </Tarjeta>
        <Mensaje texto={error} />
        <Boton texto={plan ? 'Guardar plan' : 'Agregar plan'} icono="checkmark" onPress={guardar} cargando={guardando} />

        {plan && datos && (
          <>
            <Seccion>Regla de firma del plan</Seccion>
            <Tarjeta onPress={() => { setFr(formularioDeRegla(reglaPlan, null)); setConLabRegla(true); setHojaRegla(true); }} etiqueta="Editar la regla de firma del plan">
              <Text style={s.filaTitulo}>
                {reglaPlan ? `Teoría ${reglaPlan.minimo_teoria} %, laboratorio ${reglaPlan.minimo_laboratorio ?? '—'} %, asistencia ${reglaPlan.minimo_asistencia} %` : 'Sin regla propia: se usa la del reglamento'}
              </Text>
              <Text style={[s.filaDetalle, { marginTop: 4 }]}>La usan todas las materias que no tengan una regla propia. Tocá para cambiarla.</Text>
            </Tarjeta>

            <Seccion accion={{ texto: '+ Nuevo grupo', onPress: () => setGrupo({ id: null, nombre: '', cantidad: '1' }) }}>Optativas</Seccion>
            {datos.grupos.length === 0 ? (
              <Text style={s.filaDetalle}>Sin grupos de optativas. Un grupo es, por ejemplo, "Optativas de 5.º nivel: elegir 2".</Text>
            ) : (
              <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
                {datos.grupos.map((g, i) => (
                  <Fila
                    key={g.id}
                    icono="git-branch-outline"
                    titulo={g.nombre}
                    detalle={`Hay que aprobar ${g.cantidad_exigida} de ${datos.materias.filter((m) => m.grupo_optativa_id === g.id).length} materias`}
                    onPress={() => setGrupo({ id: g.id, nombre: g.nombre, cantidad: String(g.cantidad_exigida) })}
                    ultima={i === datos.grupos.length - 1}
                  />
                ))}
              </Tarjeta>
            )}

            <Seccion>{`Materias (${datos.materias.length})`}</Seccion>
            {niveles.map(([nivel, ms]) => (
              <View key={nivel}>
                <Text style={[s.etiqueta, { marginTop: espacio.m, marginBottom: espacio.s }]}>{`Nivel ${nivel}`}</Text>
                <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
                  {ms.map((m, i) => (
                    <Fila
                      key={m.id}
                      titulo={m.nombre}
                      detalle={`${resumenHoras(m)}${m.tiene_laboratorio ? ', con laboratorio' : ''}${m.grupo_optativa_id ? `, optativa (${nombreGrupo(m.grupo_optativa_id) ?? ''})` : ''}`}
                      derecha={datos.reglas.some((r) => r.materia_id === m.id) ? <Insignia texto="Regla propia" color={colores.azul} fondo={fondos.tarjeta} /> : undefined}
                      onPress={() => abrirPantalla(`/admin/materia?id=${m.id}&plan=${plan.id}`)}
                      ultima={i === ms.length - 1}
                    />
                  ))}
                </Tarjeta>
              </View>
            ))}

            {confirmar && <Mensaje texto="¿Seguro? Solo se borra un plan sin materias. Si solo querés esconderlo, apagá Plan vigente. Tocá de nuevo para borrarlo." />}
            <Boton texto={confirmar ? 'Sí, borrar' : 'Borrar plan'} variante="peligro" icono="trash-outline" onPress={borrar} deshabilitado={guardando} estilo={{ marginTop: espacio.xl }} />
          </>
        )}
        <View style={{ height: 88 }} />
      </Pantalla>
      {plan && <BotonFlotante etiqueta="Nueva materia" onPress={() => abrirPantalla(`/admin/materia?plan=${plan.id}`)} />}

      <Hoja visible={hojaRegla} titulo="Regla de firma del plan" onCerrar={() => setHojaRegla(false)} pie={<Boton texto="Guardar regla" icono="checkmark" onPress={guardarRegla} cargando={guardando} />}>
        <FormRegla f={fr} onCambio={setFr} conLab={conLabRegla} />
        <Mensaje texto={error} />
      </Hoja>

      <Hoja
        visible={grupo != null}
        titulo={grupo?.id ? 'Editar grupo' : 'Nuevo grupo de optativas'}
        onCerrar={() => { setConfirmarGrupo(false); setGrupo(null); }}
        pie={<Boton texto="Guardar grupo" icono="checkmark" onPress={guardarElGrupo} cargando={guardando} />}
      >
        {grupo && (
          <>
            <Campo etiqueta="Nombre" value={grupo.nombre} onChangeText={(nombre) => setGrupo({ ...grupo, nombre })} placeholder="Optativas de 5.º nivel" />
            <Campo etiqueta="Cuántas hay que aprobar" value={grupo.cantidad} onChangeText={(cantidad) => setGrupo({ ...grupo, cantidad })} keyboardType="number-pad" />
            <Mensaje texto={error} />
            {grupo.id && datos && confirmarGrupo && <Mensaje texto="¿Seguro? Las materias del grupo dejan de ser optativas. Tocá de nuevo para borrarlo." />}
            {grupo.id && datos && (
              <Boton texto={confirmarGrupo ? 'Sí, borrar el grupo' : 'Borrar grupo (las materias dejan de ser optativas)'} variante="peligro" icono="trash-outline" onPress={() => borrarElGrupo(datos.grupos.find((g) => g.id === grupo.id) as GrupoOptativasDb)} deshabilitado={guardando} />
            )}
          </>
        )}
      </Hoja>
    </View>
  );
}
