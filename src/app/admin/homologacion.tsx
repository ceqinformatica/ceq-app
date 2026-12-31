import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { BarraSuperior, Boton, Campo, Cargando, Chip, Fila, Mensaje, Pantalla, s, Segmentado, Seccion, Tarjeta } from '../../components/ui';
import { borrarHomologacion, cargarHomologacion, guardarHomologacion } from '../../datos/homologaciones';
import { aFormulario, CARRERAS_FCQ, FUENTE_OFICIAL_2008_2018, LIMITE_MATERIA_HOMOLOGACION, LIMITE_NOTA_HOMOLOGACION, LIMITE_ORIGEN, nombreCarrera, TIPOS_HOMOLOGACION, validarHomologacion, type FormularioHomologacion, type TipoHomologacion } from '../../lib/homologaciones';
import { colores, espacio, fondos } from '../../tema';
import { useTema } from '../../context/TemaProvider';
import { textoError } from '../../lib/errores';
import { useCuenta } from '../../components/useCuenta';
import { volverA } from '../../components/Transformacion';

const volver = () => volverA('/admin/homologaciones');

export default function EditarHomologacion() {
  const miCuenta = useCuenta();
  useTema();
  const { id, carrera, tipo: tipoParam } = useLocalSearchParams<{ id?: string; carrera?: string; tipo?: string }>();
  const tipoInicial: TipoHomologacion = tipoParam === 'convalidacion' ? 'convalidacion' : 'homologacion';
  const editando = Boolean(id);
  const [cargando, setCargando] = useState(editando);
  const [f, setF] = useState<FormularioHomologacion>({
    tipo: tipoInicial, carrera: carrera ?? 'IQ', plan_origen: tipoInicial === 'homologacion' ? '2018' : '', plan_destino: tipoInicial === 'homologacion' ? '2026' : '2018', materia_origen: '', materia_destino: '', nivel_origen: '', nivel_destino: '', nota: '', fuente: '',
  });
  const [visible, setVisible] = useState(true);
  const [clave, setClave] = useState<string | null>(null);
  const [fallaCarga, setFallaCarga] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [confirmarBorrar, setConfirmarBorrar] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    cargarHomologacion(id)
      .then((h) => {
        if (!h) { setFallaCarga(true); return setError('Esta fila ya no existe.'); }
        setF(aFormulario(h));
        setClave(h.clave);
        setVisible(h.publicado);
      })
      .catch((e) => { setFallaCarga(true); setError(textoError(e, 'No se pudo cargar.')); })
      .finally(() => setCargando(false));
  }, [id]);

  const cambiar = <K extends keyof FormularioHomologacion>(k: K) => (v: FormularioHomologacion[K]) => setF((x) => ({ ...x, [k]: v }));

  const guardar = async () => {
    setError(null);
    const r = validarHomologacion(f);
    if ('error' in r) return setError(r.error);
    setGuardando(true);
    try {
      await guardarHomologacion(miCuenta, id ?? null, r.fila, visible);
      volver();
    } catch (e) {
      setError(textoError(e, 'No se pudo guardar.'));
    } finally {
      setGuardando(false);
    }
  };

  // Las de la carga oficial (con clave) solo se ocultan: si se borraran, volverían al re-ejecutar la migración.
  const deLaCarga = clave != null;

  const borrar = async () => {
    if (!id || deLaCarga) return;
    if (!confirmarBorrar) return setConfirmarBorrar(true);
    setGuardando(true);
    try {
      await borrarHomologacion(miCuenta, id);
      volver();
    } catch (e) {
      setError(textoError(e, 'No se pudo borrar.'));
      setGuardando(false);
    }
  };

  const info = TIPOS_HOMOLOGACION[f.tipo];
  const esConv = f.tipo === 'convalidacion';
  const titulo = `${editando ? 'Editar' : 'Nueva'} ${info.titulo.toLowerCase()}`;
  if (cargando) {
    return (
      <Pantalla>
        <BarraSuperior titulo={titulo} onVolver={volver} />
        <Cargando />
      </Pantalla>
    );
  }

  if (fallaCarga) {
    return (
      <Pantalla>
        <BarraSuperior titulo={titulo} onVolver={volver} />
        <Mensaje texto={error} />
        <Boton texto="Volver" icono="arrow-back" variante="secundario" onPress={volver} />
      </Pantalla>
    );
  }

  const siglas = Object.keys(CARRERAS_FCQ);
  return (
    <Pantalla>
      <BarraSuperior titulo={titulo} onVolver={volver} />

      {!editando && (
        <Segmentado
          opciones={[{ valor: 'homologacion', texto: 'Homologación' }, { valor: 'convalidacion', texto: 'Convalidación' }]}
          valor={f.tipo}
          onCambio={(t) => setF((x) => (x.tipo === t ? x : { ...x, tipo: t, plan_origen: t === 'homologacion' ? '2018' : '', plan_destino: t === 'homologacion' ? '2026' : '2018' }))}
          estilo={{ marginBottom: espacio.m }}
        />
      )}
      <Text style={[s.filaDetalle, { marginBottom: espacio.l }]}>{info.quees}</Text>

      <Seccion>Carrera de la FCQ</Seccion>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
        {siglas.map((c) => <Chip key={c} texto={nombreCarrera(c)} elegido={f.carrera === c} onPress={() => cambiar('carrera')(c)} />)}
        {!siglas.includes(f.carrera) && <Chip texto={f.carrera} elegido />}
      </View>

      <Seccion>{esConv ? 'De dónde viene la materia' : 'Planes'}</Seccion>
      <Campo
        etiqueta={info.origenEtiqueta}
        value={f.plan_origen}
        onChangeText={cambiar('plan_origen')}
        maxLength={esConv ? LIMITE_ORIGEN : 20}
        placeholder={info.origenEjemplo}
      />
      <Campo etiqueta="Plan de destino (el de la FCQ)" value={f.plan_destino} onChangeText={cambiar('plan_destino')} maxLength={20} placeholder="Ej.: 2026" />

      <Seccion>Materias</Seccion>
      <Campo
        etiqueta={esConv ? 'Materia aprobada en la otra institución' : 'Materia que aprobaste (origen)'}
        value={f.materia_origen}
        onChangeText={cambiar('materia_origen')}
        maxLength={LIMITE_MATERIA_HOMOLOGACION}
        placeholder="Ej.: Cálculo I"
        ayuda={'Si la facultad pide dos materias juntas, escribilas con "y": Física I y Física II.'}
      />
      <Campo etiqueta="Se reconoce como (materia de la FCQ)" value={f.materia_destino} onChangeText={cambiar('materia_destino')} maxLength={LIMITE_MATERIA_HOMOLOGACION} placeholder="Ej.: Cálculo" />

      <Seccion>Datos opcionales</Seccion>
      <Campo etiqueta="Nivel de origen" value={f.nivel_origen} onChangeText={cambiar('nivel_origen')} maxLength={40} placeholder="Ej.: 3" />
      <Campo etiqueta="Nivel de destino" value={f.nivel_destino} onChangeText={cambiar('nivel_destino')} maxLength={40} placeholder="Ej.: 3" />
      <Campo etiqueta="Aclaración para el estudiante" value={f.nota} onChangeText={cambiar('nota')} maxLength={LIMITE_NOTA_HOMOLOGACION} multiline placeholder="Ej.: Solo si aprobaste también el laboratorio." />

      <Seccion>De dónde sale</Seccion>
      <Campo etiqueta="Fuente" value={f.fuente} onChangeText={cambiar('fuente')} maxLength={200} placeholder={FUENTE_OFICIAL_2008_2018} ayuda="Resolución o carta de Secretaría Académica. Tiene que ser una fuente oficial." />

      <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
        <Fila
          icono="eye-outline"
          titulo="Visible en la app"
          detalle="Apagalo para ocultarla sin borrarla."
          derecha={<Switch value={visible} onValueChange={setVisible} accessibilityLabel="Visible en la app" trackColor={{ true: fondos.marino, false: colores.linea }} thumbColor={colores.blanco} />}
          ultima
        />
      </Tarjeta>

      <Mensaje texto={error} />
      <Boton texto={editando ? 'Guardar cambios' : `Agregar ${info.titulo.toLowerCase()}`} icono="checkmark" onPress={guardar} cargando={guardando} />
      {editando && deLaCarga && (
        <Text style={[s.filaDetalle, { marginTop: espacio.m }]}>Esta fila es de la carga oficial de la FCQ: para sacarla de la app, apagá "Visible en la app".</Text>
      )}
      {editando && !deLaCarga && (
        <>
          {confirmarBorrar && <Mensaje texto="¿Seguro? Desaparece de la app para todos. Si solo querés esconderla, apagá Visible. Tocá de nuevo para borrarla." />}
          <Boton texto={confirmarBorrar ? 'Sí, borrar' : `Borrar ${info.titulo.toLowerCase()}`} variante="peligro" icono="trash-outline" onPress={borrar} deshabilitado={guardando} estilo={{ marginTop: espacio.m }} />
        </>
      )}
      <View style={{ height: espacio.xl }} />
    </Pantalla>
  );
}
