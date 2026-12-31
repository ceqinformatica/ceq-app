import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { usarDatos } from '../../datos/usarDatos';
import { Switch, Text, View } from 'react-native';
import { BarraSuperior, Boton, Campo, Cargando, Fila, Insignia, Mensaje, Pantalla, s, Seccion, Tarjeta } from '../../components/ui';
import { borrarCarrera, cargarCarrerasAdmin, guardarCarrera } from '../../datos/catalogo-admin';
import { validarCarrera, type FormularioCarrera } from '../../lib/catalogo-admin';
import { textoError } from '../../lib/errores';
import type { Plan } from '../../lib/tipos-db';
import { colores, espacio, fondos } from '../../tema';
import { useTema } from '../../context/TemaProvider';
import { useCuenta } from '../../components/useCuenta';
import { abrirPantalla, volverA } from '../../components/Transformacion';

const volver = () => volverA('/admin/carreras');

export default function EditarCarrera() {
  const miCuenta = useCuenta();
  useTema();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editando = Boolean(id);
  const [cargando, setCargando] = useState(editando);
  const [f, setF] = useState<FormularioCarrera>({ nombre: '', sigla: '', semestres: '10', activa: true });
  // Los planes se vuelven a leer al volver a esta pantalla (por ejemplo, tras crear uno).
  const { datos: todo } = usarDatos(cargarCarrerasAdmin, []);
  const planes: Plan[] = (todo?.planes ?? []).filter((p) => p.carrera_id === id);
  const [guardando, setGuardando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    cargarCarrerasAdmin()
      .then(({ carreras }) => {
        const c = carreras.find((x) => x.id === id);
        if (!c) return setError('Esta carrera ya no existe.');
        setF({ nombre: c.nombre, sigla: c.sigla ?? '', semestres: String(c.semestres), activa: c.activa });
      })
      .catch((e) => setError(textoError(e, 'No se pudo cargar la carrera.')))
      .finally(() => setCargando(false));
  }, [id]);

  const guardar = async () => {
    setError(null);
    const r = validarCarrera(f);
    if ('error' in r) return setError(r.error);
    setGuardando(true);
    try {
      const nuevoId = await guardarCarrera(miCuenta, id ?? null, r.carrera);
      if (editando) volver();
      else router.replace(`/admin/carrera?id=${nuevoId}`);
    } catch (e) {
      setError(textoError(e, 'No se pudo guardar.'));
    } finally {
      setGuardando(false);
    }
  };

  const borrar = async () => {
    if (!id) return;
    if (!confirmar) return setConfirmar(true);
    setGuardando(true);
    try {
      await borrarCarrera(miCuenta, id);
      volver();
    } catch (e) {
      setError(textoError(e, 'No se pudo borrar.'));
      setConfirmar(false);
      setGuardando(false);
    }
  };

  const titulo = editando ? 'Editar carrera' : 'Nueva carrera';
  if (cargando) return <Pantalla><BarraSuperior titulo={titulo} onVolver={volver} /><Cargando /></Pantalla>;

  return (
    <Pantalla>
      <BarraSuperior titulo={titulo} onVolver={volver} />
      <Campo etiqueta="Nombre" value={f.nombre} onChangeText={(nombre) => setF({ ...f, nombre })} placeholder="Ej.: Ingeniería Química" />
      <View style={{ flexDirection: 'row', gap: espacio.m }}>
        <Campo etiqueta="Sigla" value={f.sigla} onChangeText={(sigla) => setF({ ...f, sigla })} autoCapitalize="characters" placeholder="IQ" estilo={{ flex: 1 }} />
        <Campo etiqueta="Semestres" value={f.semestres} onChangeText={(semestres) => setF({ ...f, semestres })} keyboardType="number-pad" estilo={{ flex: 1 }} />
      </View>
      <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
        <Fila
          icono="eye-outline"
          titulo="Visible en la app"
          detalle="Apagala para esconderla sin borrar nada: los estudiantes que ya la tienen la siguen usando."
          derecha={<Switch value={f.activa} onValueChange={(activa) => setF({ ...f, activa })} accessibilityLabel="Visible en la app" trackColor={{ true: fondos.marino, false: colores.linea }} thumbColor={colores.blanco} />}
          ultima
        />
      </Tarjeta>

      {editando && (
        <>
          <Seccion accion={{ texto: '+ Nuevo plan', onPress: () => abrirPantalla(`/admin/plan?carrera=${id}`) }}>Planes</Seccion>
          {planes.length === 0 ? (
            <Text style={s.filaDetalle}>Todavía no tiene planes.</Text>
          ) : (
            <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
              {planes.map((p, i) => (
                <Fila
                  key={p.id}
                  icono="layers-outline"
                  titulo={p.nombre}
                  detalle={`${p.anio ?? 'sin año'}${p.vigente ? '' : ' - oculto'}`}
                  derecha={p.vigente ? undefined : <Insignia texto="Oculto" color={colores.gris} fondo={fondos.grisFondo} />}
                  onPress={() => abrirPantalla(`/admin/plan?id=${p.id}`)}
                  ultima={i === planes.length - 1}
                />
              ))}
            </Tarjeta>
          )}
        </>
      )}

      <Mensaje texto={error} />
      <Boton texto={editando ? 'Guardar cambios' : 'Agregar carrera'} icono="checkmark" onPress={guardar} cargando={guardando} />
      {editando && (
        <>
          {confirmar && <Mensaje texto="¿Seguro? Solo se borra si no tiene planes (también se pierden sus horarios publicados). Si solo querés esconderla, apagá Visible. Tocá de nuevo para borrarla." />}
          <Boton texto={confirmar ? 'Sí, borrar' : 'Borrar carrera'} variante="peligro" icono="trash-outline" onPress={borrar} deshabilitado={guardando} estilo={{ marginTop: espacio.m }} />
        </>
      )}
      <View style={{ height: espacio.xl }} />
    </Pantalla>
  );
}
