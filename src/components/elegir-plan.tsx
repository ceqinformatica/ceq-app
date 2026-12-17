/**
 * Elegir carrera, plan y año de ingreso. Lo usan la bienvenida (primera vez)
 * y "Cambiar carrera o plan" del perfil.
 *
 * Al cambiar, el perfil no se toca hasta Guardar: si se cierra la app a mitad
 * de camino, la cuenta sigue con su carrera y su plan (auditoría del 16/12).
 */
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useSesion } from '../context/SesionProvider';
import { db, MODO_DEMO } from '../datos/demo';
import { listarCarreras, listarPlanes } from '../lib/catalogo';
import { textoError } from '../lib/errores';
import { hayCambioDePlan, planDeLaCarrera, planPorDefecto } from '../lib/plan-elegido';
import type { Carrera, Plan } from '../lib/tipos-db';
import { espacio, fondos } from '../tema';
import { Boton, Campo, Cargando, EstadoVacio, Mensaje, Opcion, s, Seccion, Tarjeta } from './ui';

const carreras$ = () => (MODO_DEMO ? Promise.resolve(db.carreras) : listarCarreras());
const planes$ = (id: string) => (MODO_DEMO ? Promise.resolve(db.planes.filter((p) => p.carrera_id === id)) : listarPlanes(id));

export function ElegirPlan({ modo, onGuardado, onCancelar }: {
  /** `inicio`: primera vez (con nombre y año). `cambio`: desde el perfil, solo carrera y plan. */
  modo: 'inicio' | 'cambio';
  /** Después de guardar sin error. */
  onGuardado?: () => void;
  /** Solo en `cambio`: volver sin cambiar nada. */
  onCancelar?: () => void;
}) {
  const { perfil, actualizarPerfil } = useSesion();
  const cambio = modo === 'cambio';
  const [carreras, setCarreras] = useState<Carrera[] | null>(null);
  const [planes, setPlanes] = useState<Plan[] | null>(null);
  // Al cambiar, arranca con la carrera y el plan de ahora marcados.
  const [carreraId, setCarreraId] = useState<string | null>(cambio ? perfil?.carrera_id ?? null : null);
  const [planId, setPlanId] = useState<string | null>(null);
  const [nombre, setNombre] = useState(perfil?.nombre ?? '');
  const [anio, setAnio] = useState(perfil?.anio_ingreso != null ? String(perfil.anio_ingreso) : '');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Errores de carga, aparte del de guardar: cada lista ofrece Reintentar.
  const [errorCarreras, setErrorCarreras] = useState<string | null>(null);
  const [errorPlanes, setErrorPlanes] = useState<string | null>(null);
  const [intentoCarreras, setIntentoCarreras] = useState(0);
  const [intentoPlanes, setIntentoPlanes] = useState(0);
  const planActual = cambio ? perfil?.plan_id ?? null : null;

  useEffect(() => {
    let vigente = true;
    setErrorCarreras(null);
    carreras$()
      .then((cs) => vigente && setCarreras(cs))
      .catch((e) => vigente && setErrorCarreras(textoError(e, 'Probá de nuevo.')));
    return () => {
      vigente = false;
    };
  }, [intentoCarreras]);

  useEffect(() => {
    if (!carreraId) return;
    // Si elige rápido dos carreras, la respuesta de la primera llega tarde y
    // no debe pisar los planes (ni el plan elegido) de la segunda.
    let vigente = true;
    setPlanes(null);
    setPlanId(null);
    setErrorPlanes(null);
    planes$(carreraId)
      .then((ps) => {
        if (!vigente) return;
        const propios = ps.filter((p) => p.carrera_id === carreraId);
        setPlanes(propios);
        setPlanId(planPorDefecto(propios, planActual));
      })
      .catch((e) => vigente && setErrorPlanes(textoError(e, 'Probá de nuevo.')));
    return () => {
      vigente = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carreraId, intentoPlanes]);

  const planValido = planDeLaCarrera(planes, carreraId, planId);
  const anioNum = Number(anio);
  const anioValido = cambio || !anio || (anioNum >= 1990 && anioNum <= new Date().getFullYear());
  const paso = !carreraId ? 1 : !planId ? 2 : 3;
  const puedeGuardar = cambio ? hayCambioDePlan(planActual, planes, carreraId, planId) : planValido && anioValido;

  const guardar = async () => {
    if (!puedeGuardar) return;
    setGuardando(true);
    // Carrera y plan se cambian juntos y recién acá: nunca queda el perfil sin plan.
    const e = cambio
      ? await actualizarPerfil({ carrera_id: carreraId, plan_id: planId })
      : await actualizarPerfil({ nombre: nombre.trim() || null, carrera_id: carreraId, plan_id: planId, anio_ingreso: anio ? anioNum : null });
    setGuardando(false);
    setError(e);
    if (!e) onGuardado?.();
  };

  return (
    <>
      {!cambio && (
        <>
          <View style={{ flexDirection: 'row', gap: 6, marginTop: espacio.l, marginBottom: espacio.s }} accessibilityLabel={`Paso ${paso} de 3`}>
            {[1, 2, 3].map((n) => (
              <View key={n} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: n <= paso ? fondos.marino : fondos.linea }} />
            ))}
          </View>
          <Seccion>Tus datos</Seccion>
          <Campo etiqueta="Nombre y apellido" value={nombre} onChangeText={setNombre} autoComplete="name" maxLength={120} />
          <Campo etiqueta="Año de ingreso (opcional)" value={anio} onChangeText={setAnio} keyboardType="number-pad" maxLength={4} placeholder={String(new Date().getFullYear())} />
          {!anioValido && <Mensaje texto="Revisá el año de ingreso." />}
        </>
      )}
      {cambio && (
        <Text style={[s.filaDetalle, { marginTop: espacio.m }]}>
          Hasta que toques Guardar seguís con tu plan de ahora. Lo que ya cargaste (materias, notas y finales) queda guardado con cada plan: si volvés a uno, lo vas a ver de nuevo.
        </Text>
      )}

      <Seccion>Carrera</Seccion>
      {carreras == null && !errorCarreras && <Cargando />}
      {errorCarreras && (
        <>
          <Mensaje texto={`No pudimos cargar las carreras: ${errorCarreras}`} />
          <Boton texto="Reintentar" variante="fantasma" compacto icono="refresh" onPress={() => setIntentoCarreras((n) => n + 1)} />
        </>
      )}
      {carreras?.length === 0 && (
        <Tarjeta>
          <EstadoVacio icono="construct-outline" titulo="Carreras en preparación" texto="El CEQ está cargando las carreras. Volvé a entrar en un rato." />
        </Tarjeta>
      )}
      {carreras?.map((c) => (
        <Opcion key={c.id} icono="school-outline" texto={c.nombre} detalle={`${c.semestres} semestres`} elegida={c.id === carreraId} onPress={() => setCarreraId(c.id)} />
      ))}

      {carreraId && (
        <>
          <Seccion>Plan de estudios</Seccion>
          {planes == null && !errorPlanes && <Cargando />}
          {errorPlanes && (
            <>
              <Mensaje texto={`No pudimos cargar los planes: ${errorPlanes}`} />
              <Boton texto="Reintentar" variante="fantasma" compacto icono="refresh" onPress={() => setIntentoPlanes((n) => n + 1)} />
            </>
          )}
          {planes?.length === 0 && <Text style={s.filaDetalle}>Esta carrera todavía no tiene planes cargados.</Text>}
          {planes?.map((p) => (
            <Opcion
              key={p.id}
              icono="git-network-outline"
              texto={p.nombre}
              detalle={[p.id === planActual ? 'Tu plan de ahora' : null, p.anio ? `Desde ${p.anio}` : null, p.vigente ? 'Vigente' : null].filter(Boolean).join(' - ') || undefined}
              elegida={p.id === planId}
              onPress={() => setPlanId(p.id)}
            />
          ))}
          <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>
            {cambio
              ? '¿No sabés cuál es tu plan? Fijate en tu año de ingreso o preguntá en el CEQ.'
              : '¿No sabés cuál es tu plan? Fijate en tu año de ingreso o preguntá en el CEQ. Lo podés cambiar después desde tu perfil.'}
          </Text>
        </>
      )}

      <Mensaje texto={error} />
      <Boton texto={cambio ? 'Guardar' : 'Empezar'} icono={cambio ? 'checkmark' : 'arrow-forward'} onPress={guardar} cargando={guardando} deshabilitado={!puedeGuardar} estilo={{ marginTop: espacio.l }} />
      {cambio && onCancelar && <Boton texto="Cancelar" variante="fantasma" onPress={onCancelar} deshabilitado={guardando} />}
    </>
  );
}
