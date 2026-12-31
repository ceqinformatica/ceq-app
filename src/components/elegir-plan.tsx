/**
 * Elegir carrera, plan y año de ingreso. Lo usan la bienvenida (paso "Tus estudios" y
 * "¿Llevás otra carrera?"), "Agregar otra carrera" y "Cambiar carrera o plan" del perfil.
 *
 * En modo `paso` no guarda nada: devuelve lo elegido con `onListo` (la bienvenida guarda todo junto al final,
 * porque con el plan puesto la app ya salta a Inicio).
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
import { anioIngresoValido } from '../lib/mis-carreras';
import { reemplazarEnLista } from '../datos/mis-carreras';
import { hayCambioDePlan, planDeLaCarrera, planPorDefecto } from '../lib/plan-elegido';
import type { Carrera, Plan } from '../lib/tipos-db';
import { espacio, fondos } from '../tema';
import { Boton, Campo, Cargando, EstadoVacio, Mensaje, Opcion, s, Seccion, Tarjeta } from './ui';
import { useCuenta } from './useCuenta';

const carreras$ = () => (MODO_DEMO ? Promise.resolve(db.carreras) : listarCarreras());
const planes$ = (id: string) => (MODO_DEMO ? Promise.resolve(db.planes.filter((p) => p.carrera_id === id)) : listarPlanes(id));

export interface EstudiosElegidos { carreraId: string; planId: string; anio: number | null; carreraNombre: string; planNombre: string }

export function ElegirPlan({ modo, onGuardado, onCancelar, onListo, textoBoton, excluirPlanes, inicial, pasoSiguiente, onAgregarOtra }: {
  /** `paso`: elige carrera, plan y año y los devuelve con `onListo`. `cambio`: desde el perfil, reemplaza la carrera de ahora. */
  modo: 'paso' | 'cambio';
  /** Después de guardar sin error (`cambio`). */
  onGuardado?: () => void;
  /** `cambio`: ir a sumar otra carrera en vez de reemplazar la de ahora. Sin esto no se ofrece. */
  onAgregarOtra?: () => void;
  /** Volver sin cambiar nada. */
  onCancelar?: () => void;
  /** `paso`: lo elegido. */
  onListo?: (e: EstudiosElegidos) => void | Promise<void>;
  textoBoton?: string;
  /** Planes que la persona ya tiene cargados: no se pueden elegir de nuevo. */
  excluirPlanes?: string[];
  /** `paso`: lo que ya había elegido (al volver atrás). */
  inicial?: EstudiosElegidos | null;
  /** Texto que reemplaza el aviso de "lo podés cambiar después". */
  pasoSiguiente?: string;
}) {
  const miCuenta = useCuenta();
  const { perfil, actualizarPerfil, sesion } = useSesion();
  const cambio = modo === 'cambio';
  const [carreras, setCarreras] = useState<Carrera[] | null>(null);
  const [planes, setPlanes] = useState<Plan[] | null>(null);
  // Al cambiar, arranca con la carrera y el plan de ahora marcados.
  const [carreraId, setCarreraId] = useState<string | null>(cambio ? perfil?.carrera_id ?? null : inicial?.carreraId ?? null);
  const [planId, setPlanId] = useState<string | null>(null);
  const [anio, setAnio] = useState(inicial?.anio != null ? String(inicial.anio) : !inicial && !excluirPlanes && perfil?.anio_ingreso != null ? String(perfil.anio_ingreso) : '');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Errores de carga, aparte del de guardar: cada lista ofrece Reintentar.
  const [errorCarreras, setErrorCarreras] = useState<string | null>(null);
  const [errorPlanes, setErrorPlanes] = useState<string | null>(null);
  const [intentoCarreras, setIntentoCarreras] = useState(0);
  const [intentoPlanes, setIntentoPlanes] = useState(0);
  const planActual = cambio ? perfil?.plan_id ?? null : inicial?.planId ?? null;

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
  const anioValido = cambio || anioIngresoValido(anio);
  const yaLaTiene = !!planId && !!excluirPlanes?.includes(planId) && !(cambio && planId === perfil?.plan_id);
  const puedeGuardar = !yaLaTiene && (cambio ? hayCambioDePlan(perfil?.plan_id, planes, carreraId, planId) : planValido && anioValido);

  const guardar = async () => {
    if (!puedeGuardar) return;
    if (!cambio) {
      if (carreraId && planId) {
        setGuardando(true);
        try {
          await onListo?.({
            carreraId, planId, anio: anio ? anioNum : null,
            carreraNombre: carreras?.find((c) => c.id === carreraId)?.nombre ?? 'Carrera',
            planNombre: planes?.find((p) => p.id === planId)?.nombre ?? 'Plan',
          });
        } finally {
          setGuardando(false);
        }
      }
      return;
    }
    setGuardando(true);
    // Carrera y plan se cambian juntos y recién acá: nunca queda el perfil sin plan.
    const e = await actualizarPerfil({ carrera_id: carreraId, plan_id: planId });
    if (!e && carreraId && planId && sesion) await reemplazarEnLista(miCuenta, sesion.user.id, perfil?.plan_id ?? null, { carrera_id: carreraId, plan_id: planId, anio_ingreso: perfil?.anio_ingreso ?? null }).catch(() => undefined);
    setGuardando(false);
    setError(e);
    if (!e) onGuardado?.();
  };

  return (
    <>
      {cambio && (
        <Text style={[s.filaDetalle, { marginTop: espacio.m }]}>
          Esto reemplaza la carrera o el plan que tenés a la vista ahora. Hasta que toques Guardar seguís con tu plan de ahora. Lo que ya cargaste (materias, notas y finales) queda guardado con cada plan: si volvés a uno, lo vas a ver de nuevo.
        </Text>
      )}
      {cambio && onAgregarOtra && (
        <Tarjeta variante="celeste" estilo={{ marginTop: espacio.m }}>
          <Text style={s.filaTitulo}>¿Querés tener más de una carrera?</Text>
          <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>No cambies la de ahora: sumá la otra y pasás de una a otra cuando quieras.</Text>
          <Boton texto="Agregar otra carrera" variante="secundario" icono="add" onPress={onAgregarOtra} />
        </Tarjeta>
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
              : pasoSiguiente ?? '¿No sabés cuál es tu plan? Fijate en tu año de ingreso o preguntá en el CEQ. Lo podés cambiar después desde tu perfil.'}
          </Text>
        </>
      )}

      {!cambio && (
        <>
          <Seccion>Año de ingreso</Seccion>
          <Campo etiqueta="Año de ingreso (opcional)" value={anio} onChangeText={setAnio} keyboardType="number-pad" maxLength={4} placeholder={String(new Date().getFullYear())} />
          {!anioValido && <Mensaje texto="Revisá el año de ingreso." />}
        </>
      )}
      {yaLaTiene && <Mensaje texto="Ya tenés cargado ese plan. Cambiá de carrera desde Mis carreras, en tu perfil." />}
      <Mensaje texto={error} />
      <Boton texto={textoBoton ?? (cambio ? 'Guardar' : 'Seguir')} icono={cambio ? 'checkmark' : 'arrow-forward'} onPress={guardar} cargando={guardando} deshabilitado={!puedeGuardar} estilo={{ marginTop: espacio.l }} />
      {onCancelar && <Boton texto={cambio ? 'Cancelar' : 'Volver'} variante="fantasma" onPress={onCancelar} deshabilitado={guardando} />}
    </>
  );
}
