import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { FormRegla, Interruptor } from '../../components/admin-catalogo';
import { BarraSuperior, Boton, Campo, Cargando, Chip, Fila, Hoja, Mensaje, Opcion, Pantalla, s, Seccion, Tarjeta } from '../../components/ui';
import { borrarMateria, cargarPlanAdmin, guardarMateria, type PlanAdmin } from '../../datos/catalogo-admin';
import { usarDatos } from '../../datos/usarDatos';
import {
  formularioDeMateria, formularioDeRegla, idsQueHacenCiclo, SEMANAS_SEMESTRE, validarMateria, validarRegla, aNumero,
  type CorrelativaForm, type FormularioMateria, type FormularioRegla,
} from '../../lib/catalogo-admin';
import { textoError } from '../../lib/errores';
import { colores, espacio } from '../../tema';
import { useTema } from '../../context/TemaProvider';
import { useCuenta } from '../../components/useCuenta';
import { volverA } from '../../components/Transformacion';
import { Despliega } from '../../components/cambio';

export default function EditarMateria() {
  useTema();
  const { id, plan: planId } = useLocalSearchParams<{ id?: string; plan?: string }>();
  const volver = () => volverA(planId ? `/admin/plan?id=${planId}` : '/admin/carreras');
  const { datos, cargando, error } = usarDatos<PlanAdmin | null>(() => (planId ? cargarPlanAdmin(planId) : Promise.resolve(null)), [planId]);
  if (cargando && !datos) return <Pantalla><BarraSuperior titulo="Materia" onVolver={volver} /><Cargando /></Pantalla>;
  if (!datos) return <Pantalla><BarraSuperior titulo="Materia" onVolver={volver} /><Mensaje texto={error ?? 'No encontramos el plan de esta materia.'} /></Pantalla>;
  return <Formulario datos={datos} id={id ?? null} volver={volver} />;
}

function Formulario({ datos, id, volver }: { datos: PlanAdmin; id: string | null; volver: () => void }) {
  const miCuenta = useCuenta();
  const materia = useMemo(() => datos.materias.find((m) => m.id === id) ?? null, [datos, id]);
  const reglaPlan = datos.reglas.find((r) => r.materia_id == null) ?? null;
  const reglaPropia = datos.reglas.find((r) => r.materia_id === id) ?? null;
  const [f, setF] = useState<FormularioMateria>(() => formularioDeMateria(materia));
  const [cor, setCor] = useState<CorrelativaForm[]>(() => datos.prerrequisitos.filter((p) => p.materia_id === id).map((p) => ({ requiereId: p.requiere_id, tipo: p.tipo })));
  const [propia, setPropia] = useState(reglaPropia != null);
  const [fr, setFr] = useState<FormularioRegla>(() => formularioDeRegla(reglaPropia, reglaPlan));
  const [hojaCor, setHojaCor] = useState(false);
  const [buscar, setBuscar] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  // Si el laboratorio se tocó a mano, las horas de práctica ya no lo cambian solas.
  const [labManual, setLabManual] = useState(materia != null);

  useEffect(() => {
    // Una materia nueva: si se cargan horas de práctica, probablemente tiene laboratorio.
    if (labManual) return;
    const h = aNumero(f.horasLab);
    setF((x) => (x.tieneLab === (h != null && h > 0) ? x : { ...x, tieneLab: h != null && h > 0 }));
  }, [f.horasLab, labManual]);

  const horasTotales = useMemo(() => {
    const v = (t: string) => aNumero(t) ?? 0;
    return (v(f.horasT) + v(f.horasRP) + v(f.horasLab)) * SEMANAS_SEMESTRE + v(f.horasExtra);
  }, [f]);
  const malos = useMemo(() => idsQueHacenCiclo(id, datos.prerrequisitos), [id, datos.prerrequisitos]);
  const porId = useMemo(() => new Map(datos.materias.map((m) => [m.id, m])), [datos]);
  const candidatas = useMemo(() => {
    const q = buscar.trim().toLowerCase();
    return datos.materias.filter((m) => m.id !== id && !cor.some((c) => c.requiereId === m.id) && (!q || m.nombre.toLowerCase().includes(q)));
  }, [datos, id, cor, buscar]);

  const cambiar = <K extends keyof FormularioMateria>(k: K) => (v: FormularioMateria[K]) => { setMsg(null); setF((x) => ({ ...x, [k]: v })); };

  const guardar = async () => {
    setMsg(null);
    const m = validarMateria(f, datos.plan.id);
    if ('error' in m) return setMsg(m.error);
    let regla = null;
    if (propia) {
      const r = validarRegla(fr, f.tieneLab);
      if ('error' in r) return setMsg(r.error);
      regla = r.regla;
    }
    setGuardando(true);
    try {
      await guardarMateria(miCuenta, id, m.materia, cor, regla);
      volver();
    } catch (e) {
      setMsg(textoError(e, 'No se pudo guardar.'));
    } finally {
      setGuardando(false);
    }
  };

  const borrar = async () => {
    if (!id) return;
    if (!confirmar) return setConfirmar(true);
    setGuardando(true);
    try {
      await borrarMateria(miCuenta, id);
      volver();
    } catch (e) {
      setMsg(textoError(e, 'No se pudo borrar.'));
      setConfirmar(false);
      setGuardando(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Pantalla>
        <BarraSuperior titulo={materia ? 'Editar materia' : 'Nueva materia'} onVolver={volver} />
        <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>{datos.carrera?.nombre} - {datos.plan.nombre}</Text>

        <Campo etiqueta="Nombre" value={f.nombre} onChangeText={cambiar('nombre')} placeholder="Ej.: Termodinámica II" />
        <View style={{ flexDirection: 'row', gap: espacio.m }}>
          <Campo etiqueta="Nivel" value={f.semestre} onChangeText={cambiar('semestre')} keyboardType="number-pad" estilo={{ flex: 1 }} />
          <Campo etiqueta="Créditos" value={f.creditos} onChangeText={cambiar('creditos')} keyboardType="decimal-pad" placeholder="—" estilo={{ flex: 1 }} />
          <Campo etiqueta="Código" value={f.codigo} onChangeText={cambiar('codigo')} autoCapitalize="characters" placeholder="—" estilo={{ flex: 1 }} />
        </View>

        <Seccion>Horas por semana</Seccion>
        <View style={{ flexDirection: 'row', gap: espacio.m }}>
          <Campo etiqueta="Teoría" value={f.horasT} onChangeText={cambiar('horasT')} keyboardType="number-pad" estilo={{ flex: 1 }} />
          <Campo etiqueta="Problemas (RP)" value={f.horasRP} onChangeText={cambiar('horasRP')} keyboardType="number-pad" estilo={{ flex: 1 }} />
          <Campo etiqueta="Laboratorio" value={f.horasLab} onChangeText={cambiar('horasLab')} keyboardType="number-pad" estilo={{ flex: 1 }} />
        </View>
        <Campo etiqueta="Horas extra del semestre" ayuda={`Pasantías o trabajo de grado. Carga total: ${horasTotales} h (horas por semana × ${SEMANAS_SEMESTRE} + extra).`} value={f.horasExtra} onChangeText={cambiar('horasExtra')} keyboardType="number-pad" />

        <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
          <Interruptor
            valor={f.tieneLab}
            onCambio={(v) => { setLabManual(true); cambiar('tieneLab')(v); }}
            titulo="Tiene laboratorio"
            detalle="Si lo apagás, la materia no muestra laboratorio ni pide su porcentaje. La resolución de problemas (RP) cuenta como parte de la teoría."
          />
        </Tarjeta>

        {datos.grupos.length > 0 && (
          <>
            <Text style={[s.etiqueta, { marginBottom: espacio.s }]}>Optativa</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
              <Chip texto="Obligatoria" elegido={f.grupoId == null} onPress={() => cambiar('grupoId')(null)} />
              {datos.grupos.map((g) => <Chip key={g.id} texto={g.nombre} elegido={f.grupoId === g.id} onPress={() => cambiar('grupoId')(g.id)} />)}
            </View>
          </>
        )}

        <Seccion accion={{ texto: '+ Agregar', onPress: () => { setBuscar(''); setHojaCor(true); } }}>Correlativas</Seccion>
        {cor.length === 0 ? (
          <Text style={s.filaDetalle}>No pide ninguna materia previa.</Text>
        ) : (
          <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
            {cor.map((c, i) => (
              <Fila
                key={c.requiereId}
                titulo={porId.get(c.requiereId)?.nombre ?? 'Materia borrada'}
                detalle={`Nivel ${porId.get(c.requiereId)?.semestre ?? '?'}`}
                derecha={(
                  <View style={{ flexDirection: 'row', gap: espacio.s, alignItems: 'center' }}>
                    <Chip texto={c.tipo === 'aprobada' ? 'Aprobada' : 'Firmada'} onPress={() => setCor(cor.map((x) => (x === c ? { ...x, tipo: c.tipo === 'aprobada' ? 'firmada' : 'aprobada' } : x)))} />
                    <Chip texto="Quitar" icono="close" onPress={() => setCor(cor.filter((x) => x !== c))} />
                  </View>
                )}
                ultima={i === cor.length - 1}
              />
            ))}
          </Tarjeta>
        )}

        <Seccion>Regla de firma</Seccion>
        <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
          <Interruptor
            valor={!propia}
            onCambio={(v) => setPropia(!v)}
            titulo="Usar la regla del plan"
            detalle={reglaPlan ? `Teoría ${reglaPlan.minimo_teoria} %, asistencia ${reglaPlan.minimo_asistencia} %` : 'La del reglamento: teoría 50 %, práctica 60 %, asistencia 60 %.'}
          />
        </Tarjeta>
        <Despliega abierto={propia}>{propia && <FormRegla f={fr} onCambio={setFr} conLab={f.tieneLab} />}</Despliega>

        <Campo etiqueta="Aclaración (opcional)" value={f.notas} onChangeText={cambiar('notas')} multiline placeholder="Por ejemplo: la cátedra cuenta distinto." ayuda="La puede ver cualquier estudiante: no escribas datos privados." />
        <Mensaje texto={msg} />
        <Boton texto="Guardar materia" icono="checkmark" onPress={guardar} cargando={guardando} />
        {materia && (
          <>
            {confirmar && <Mensaje texto="¿Seguro? Si algún estudiante la tiene cargada no se borra. Tocá de nuevo para borrarla." />}
            <Boton texto={confirmar ? 'Sí, borrar' : 'Borrar materia'} variante="peligro" icono="trash-outline" onPress={borrar} deshabilitado={guardando} estilo={{ marginTop: espacio.m }} />
          </>
        )}
        <View style={{ height: espacio.xl }} />
      </Pantalla>

      <Hoja visible={hojaCor} titulo="Agregar correlativa" onCerrar={() => setHojaCor(false)}>
        <Campo etiqueta="Buscar" value={buscar} onChangeText={setBuscar} placeholder="Nombre de la materia" autoCorrect={false} limpiable />
        {candidatas.length === 0 && <Text style={s.filaDetalle}>No hay más materias para elegir.</Text>}
        {candidatas.map((m) => {
          const ciclo = malos.has(m.id);
          return (
            <Opcion
              key={m.id}
              texto={m.nombre}
              detalle={ciclo ? 'No se puede: ya depende de esta materia' : `Nivel ${m.semestre}`}
              elegida={false}
              onPress={() => { if (ciclo) return; setCor([...cor, { requiereId: m.id, tipo: 'aprobada' }]); setHojaCor(false); }}
            />
          );
        })}
        <Text style={[s.filaDetalle, { marginTop: espacio.s, color: colores.textoSuave }]}>Por defecto pide la materia aprobada; tocá la etiqueta para pedirla solo firmada.</Text>
      </Hoja>
    </View>
  );
}
