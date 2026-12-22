import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { BarraSuperior, Boton, Campo, Cargando, Chip, Fila, Mensaje, Pantalla, s, Seccion, Tarjeta } from '../../components/ui';
import { borrarHomologacion, cargarHomologacion, guardarHomologacion } from '../../datos/homologaciones';
import { aFormulario, CARRERAS_FCQ, FUENTE_OFICIAL_2008_2018, LIMITE_MATERIA_HOMOLOGACION, LIMITE_NOTA_HOMOLOGACION, nombreCarrera, validarHomologacion, type FormularioHomologacion } from '../../lib/homologaciones';
import { colores, espacio, fondos } from '../../tema';
import { useTema } from '../../context/TemaProvider';
import { textoError } from '../../lib/errores';

const volver = () => (router.canGoBack() ? router.back() : router.replace('/admin/homologaciones'));

export default function EditarHomologacion() {
  useTema();
  const { id, carrera } = useLocalSearchParams<{ id?: string; carrera?: string }>();
  const editando = Boolean(id);
  const [cargando, setCargando] = useState(editando);
  const [f, setF] = useState<FormularioHomologacion>({
    carrera: carrera ?? 'IQ', plan_origen: '2018', plan_destino: '2026', materia_origen: '', materia_destino: '', nivel_origen: '', nivel_destino: '', nota: '', fuente: '',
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
        if (!h) { setFallaCarga(true); return setError('Esta homologación ya no existe.'); }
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
      await guardarHomologacion(id ?? null, r.fila, visible);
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
      await borrarHomologacion(id);
      volver();
    } catch (e) {
      setError(textoError(e, 'No se pudo borrar.'));
      setGuardando(false);
    }
  };

  const titulo = editando ? 'Editar homologación' : 'Nueva homologación';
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

      <Text style={[s.etiqueta, { marginBottom: espacio.s }]}>Carrera</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
        {siglas.map((c) => <Chip key={c} texto={nombreCarrera(c)} elegido={f.carrera === c} onPress={() => cambiar('carrera')(c)} />)}
        {!siglas.includes(f.carrera) && <Chip texto={f.carrera} elegido />}
      </View>

      <Seccion>Planes</Seccion>
      <Campo etiqueta="Plan de origen (el viejo)" value={f.plan_origen} onChangeText={cambiar('plan_origen')} maxLength={20} placeholder="Ej.: 2018" />
      <Campo etiqueta="Plan de destino (el nuevo)" value={f.plan_destino} onChangeText={cambiar('plan_destino')} maxLength={20} placeholder="Ej.: 2026" />

      <Seccion>Materias</Seccion>
      <Campo etiqueta="Materia que aprobaste (origen)" value={f.materia_origen} onChangeText={cambiar('materia_origen')} maxLength={LIMITE_MATERIA_HOMOLOGACION} placeholder="Ej.: Cálculo I" ayuda={'Si la facultad pide dos materias juntas, escribilas con "y": Física I y Física II.'} />
      <Campo etiqueta="Se reconoce como (destino)" value={f.materia_destino} onChangeText={cambiar('materia_destino')} maxLength={LIMITE_MATERIA_HOMOLOGACION} placeholder="Ej.: Cálculo" />
      <Campo etiqueta="Nivel de origen (opcional)" value={f.nivel_origen} onChangeText={cambiar('nivel_origen')} maxLength={40} placeholder="Ej.: 3" />
      <Campo etiqueta="Nivel de destino (opcional)" value={f.nivel_destino} onChangeText={cambiar('nivel_destino')} maxLength={40} placeholder="Ej.: 3" />
      <Campo etiqueta="Aclaración (opcional)" value={f.nota} onChangeText={cambiar('nota')} maxLength={LIMITE_NOTA_HOMOLOGACION} multiline placeholder="Ej.: Solo si aprobaste también el laboratorio." />
      <Campo etiqueta="Fuente" value={f.fuente} onChangeText={cambiar('fuente')} maxLength={200} placeholder={FUENTE_OFICIAL_2008_2018} ayuda="Resolución o nota de Secretaría Académica de donde sale. Tiene que ser una fuente oficial." />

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
      <Boton texto={editando ? 'Guardar cambios' : 'Agregar homologación'} icono="checkmark" onPress={guardar} cargando={guardando} />
      {editando && deLaCarga && (
        <Text style={[s.filaDetalle, { marginTop: espacio.m }]}>Esta fila es de la carga oficial de la FCQ: para sacarla de la app, apagá "Visible en la app".</Text>
      )}
      {editando && !deLaCarga && (
        <>
          {confirmarBorrar && <Mensaje texto="¿Seguro? Desaparece de la app para todos. Si solo querés esconderla, apagá Visible. Tocá de nuevo para borrarla." />}
          <Boton texto={confirmarBorrar ? 'Sí, borrar' : 'Borrar homologación'} variante="peligro" icono="trash-outline" onPress={borrar} deshabilitado={guardando} estilo={{ marginTop: espacio.m }} />
        </>
      )}
      <View style={{ height: espacio.xl }} />
    </Pantalla>
  );
}
