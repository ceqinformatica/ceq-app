/**
 * Varias carreras: lista para cambiar de una a otra (perfil) y selector chico de Inicio.
 * Cambiar de carrera solo cambia cuál está a la vista: cada plan guarda sus materias, notas y finales,
 * y los avisos y recordatorios llegan de todas las carreras de la lista (ver src/lib/mis-carreras.ts).
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useSesion } from '../context/SesionProvider';
import { asegurarActivaEnLista, cargarMisCarreras, guardarEnLista, quitarDeLista } from '../datos/mis-carreras';
import { puedeAgregar, type CarreraCargada } from '../lib/mis-carreras';
import { colores, espacio, fuentes } from '../tema';
import { Confirmacion } from './Confirmacion';
import { BotonIcono, Chip, Fila, Hoja, Mensaje, Opcion, s, Seccion, Tarjeta } from './ui';
import { useCuenta } from './useCuenta';
import { abrirPantalla } from './Transformacion';

/** La lista de carreras de la cuenta, al día con el perfil y cada vez que se vuelve a la pantalla. */
export function useMisCarreras() {
  const { perfil } = useSesion();
  const [lista, setLista] = useState<CarreraCargada[] | null>(null);
  const [disponible, setDisponible] = useState(false);
  const [fallo, setFallo] = useState(false);
  const [intento, setIntento] = useState(0);
  // Al volver a Inicio o al perfil (por ejemplo después de agregar o quitar una carrera) se lee de nuevo.
  useFocusEffect(useCallback(() => setIntento((n) => n + 1), []));
  useEffect(() => {
    if (!perfil?.plan_id) return;
    let vigente = true;
    cargarMisCarreras(perfil).then(
      (r) => {
        if (!vigente) return;
        setLista(r.lista);
        setDisponible(r.disponible);
        setFallo(false);
      },
      () => vigente && setFallo(true),
    );
    return () => {
      vigente = false;
    };
  }, [perfil?.plan_id, perfil?.carrera_id, perfil?.anio_ingreso, intento]); // eslint-disable-line react-hooks/exhaustive-deps
  return { lista, disponible, fallo, recargar: useCallback(() => setIntento((n) => n + 1), []) };
}

/** Pone otra carrera de la lista a la vista. Devuelve el error, o null si salió bien. */
export function useCambiarCarrera() {
  const miCuenta = useCuenta();
  const { actualizarPerfil, perfil, sesion } = useSesion();
  return useCallback(
    async (c: CarreraCargada) => {
      // La de ahora se guarda en la lista antes de irse, para poder volver con un toque.
      const previo = sesion ? await asegurarActivaEnLista(miCuenta, sesion.user.id, perfil) : null;
      if (previo) return previo;
      // Y la de destino también: si la quitaste desde otro celular, la base tomaría el cambio como
      // "Cambiar carrera o plan" y la de ahora saldría de la lista.
      const destino = sesion ? await guardarEnLista(miCuenta, sesion.user.id, [{ carrera_id: c.carreraId, plan_id: c.planId, anio_ingreso: c.anio }]) : null;
      if (destino) return destino;
      const e = await actualizarPerfil({ carrera_id: c.carreraId, plan_id: c.planId, anio_ingreso: c.anio });
      // Como al cambiar de plan: se vuelve a Inicio y todo se carga con la carrera nueva.
      if (!e) router.replace('/');
      return e;
    },
    [actualizarPerfil, miCuenta, perfil, sesion],
  );
}

const datosDe = (c: CarreraCargada) => `${c.planNombre} - ${c.anio ? `ingreso ${c.anio}` : 'sin año de ingreso'}`;
const detalleDe = (c: CarreraCargada) => [c.planNombre, c.anio ? `ingreso ${c.anio}` : null, c.activa ? 'la que ves ahora' : null].filter(Boolean).join(' - ');

/** Perfil: "Mis carreras", con todo lo de la carrera junto. Los datos vienen de `useMisCarreras`, que el perfil ya usa para su cabecera. */
export function MisCarreras({ lista, disponible, fallo, recargar }: ReturnType<typeof useMisCarreras>) {
  const miCuenta = useCuenta();
  const cambiar = useCambiarCarrera();
  const [destino, setDestino] = useState<CarreraCargada | null>(null);
  const [aQuitar, setAQuitar] = useState<CarreraCargada | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hayVarias = (lista?.length ?? 0) > 1;

  const pasar = async () => {
    if (!destino) return;
    setOcupado(true);
    const e = await cambiar(destino);
    setOcupado(false);
    setError(e);
    setDestino(null);
  };
  const quitar = async () => {
    if (!aQuitar?.id) return;
    setOcupado(true);
    const e = await quitarDeLista(miCuenta, aQuitar.id);
    setOcupado(false);
    setError(e);
    setAQuitar(null);
    recargar();
  };

  return (
    <>
      <Seccion>Mis carreras</Seccion>
      <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
        {lista?.map((c) => (c.activa ? (
          <Fila key={c.planId} icono="school-outline" titulo={c.carreraNombre} detalle={datosDe(c)} derecha={hayVarias ? <View accessible accessibilityLabel="Es la que ves ahora"><Ionicons name="checkmark-circle" size={22} color={colores.marino} /></View> : undefined} />
        ) : (
          // Quitar va fuera de la fila que cambia de carrera: adentro, el lector de pantalla no lo encuentra.
          <View key={c.planId} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Fila icono="school-outline" titulo={c.carreraNombre} detalle={datosDe(c)} derecha={<View />} onPress={() => setDestino(c)} />
            </View>
            {c.id && <BotonIcono plano tamano={18} icono="close" etiqueta={`Quitar ${c.carreraNombre} de mi lista`} onPress={() => setAQuitar(c)} />}
          </View>
        )))}
        {!lista && (fallo
          ? <Fila icono="refresh-outline" titulo="No pudimos cargar tus carreras" detalle="Revisá tu conexión y tocá para reintentar" onPress={recargar} />
          : <Fila icono="school-outline" titulo="…" detalle="Carrera y plan de estudios" />)}
        {disponible && lista && puedeAgregar(lista) && (
          <Fila icono="add-circle-outline" titulo="Agregar otra carrera" onPress={() => abrirPantalla('/agregar-carrera')} />
        )}
        {/* Abre la elección aparte: el plan de ahora sigue hasta que se guarde otro. */}
        <Fila icono="swap-horizontal" titulo="Cambiar carrera o plan" onPress={() => abrirPantalla('/cambiar-plan')} />
        <Fila icono="stats-chart-outline" titulo="Mi progreso académico" onPress={() => abrirPantalla('/estadisticas')} ultima />
      </Tarjeta>
      {hayVarias && <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>La de la tilde es la que ves ahora. Tocá otra para cambiar: cada una guarda sus propias materias y notas.</Text>}
      <Mensaje texto={error} />
      <Confirmacion
        visible={!!destino}
        icono="swap-horizontal"
        titulo={`¿Ver ${destino?.carreraNombre ?? 'esta carrera'}?`}
        detalle="Vas a ver sus materias y notas. Lo de tu otra carrera queda guardado, y los avisos y recordatorios te siguen llegando de todas."
        textoBoton="Ver esta carrera"
        cargando={ocupado}
        onCancelar={() => setDestino(null)}
        onConfirmar={pasar}
      />
      <Confirmacion
        visible={!!aQuitar}
        icono="close-circle-outline"
        tono="peligro"
        titulo={`¿Quitar ${aQuitar?.carreraNombre ?? 'esta carrera'} de tu lista?`}
        detalle="Lo que cargaste en ella no se borra: si la volvés a agregar, lo vas a ver de nuevo. Dejan de llegarte sus avisos y los recordatorios de sus clases. Los exámenes y entregas que ya cargaste siguen en tu agenda y te avisamos igual."
        textoBoton="Quitar"
        cargando={ocupado}
        onCancelar={() => setAQuitar(null)}
        onConfirmar={quitar}
      />
    </>
  );
}

/** Inicio: botón con la carrera de ahora que abre la lista para cambiar. No aparece con una sola carrera. */
export function SelectorCarrera() {
  const { lista } = useMisCarreras();
  const cambiar = useCambiarCarrera();
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cambiando, setCambiando] = useState<string | null>(null);
  if (!lista || lista.length < 2) return null;
  const activa = lista.find((c) => c.activa);

  const elegir = async (c: CarreraCargada) => {
    if (c.activa) return setAbierto(false);
    setCambiando(c.planId);
    const e = await cambiar(c);
    setCambiando(null);
    setError(e);
    if (!e) setAbierto(false);
  };

  return (
    <>
      <View style={{ flexDirection: 'row', marginTop: espacio.s }}>
        <Chip texto={activa?.carreraNombre ?? 'Mis carreras'} icono="swap-horizontal" etiqueta={`Carrera que ves: ${activa?.carreraNombre ?? ''}. Tocá para cambiar de carrera`} onPress={() => { setError(null); setAbierto(true); }} />
      </View>
      <Hoja visible={abierto} titulo="Mis carreras" onCerrar={() => (cambiando ? undefined : setAbierto(false))}>
        {lista.map((c) => (
          <Opcion key={c.planId} icono="school-outline" texto={c.carreraNombre} detalle={cambiando === c.planId ? 'Cambiando…' : detalleDe(c)} elegida={c.activa} onPress={() => (cambiando ? undefined : elegir(c))} />
        ))}
        <Mensaje texto={error} />
        <Text style={{ fontFamily: fuentes.regular, fontSize: 12, color: colores.textoSuave, marginTop: espacio.s }}>Cada carrera guarda sus propias materias y notas.</Text>
      </Hoja>
    </>
  );
}
