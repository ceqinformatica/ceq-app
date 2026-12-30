import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Boton, Campo, CabeceraMarca, Mensaje, Opcion, Pantalla, Seccion } from '../components/ui';
import { ElegirPlan, type EstudiosElegidos } from '../components/elegir-plan';
import { useSesion } from '../context/SesionProvider';
import { useTema } from '../context/TemaProvider';
import { descartarDeLista, guardarEnLista, hayVariasCarreras } from '../datos/mis-carreras';
import { salir } from '../lib/auth';
import { normalizarCi } from '../lib/carnet';
import { problemaDatosPersonales, separarNombre, TOPE_CARRERAS, unirNombre } from '../lib/mis-carreras';
import { colores, espacio, fondos, fuentes } from '../tema';
import { useCuenta } from '../components/useCuenta';
import { Cambia } from '../components/cambio';

type Paso = 'datos' | 'estudios' | 'otra' | 'otra-elegir';

/**
 * Primera vez, por partes: 1) nombre, apellido y cédula, 2) carrera, plan y año de ingreso,
 * 3) "¿Llevás otra carrera?". Nada se guarda hasta el final: con el plan ya puesto la app salta a Inicio,
 * así que no puede guardarse a mitad de camino.
 */
export default function Onboarding() {
  useTema();
  const { perfil, perfilPendiente } = useSesion();
  if (perfilPendiente) return null;
  // Con la key, si el perfil llega después de abrir la pantalla, el formulario arranca con lo que ya tiene (nombre de Google, cédula).
  return <Alta key={perfil?.id ?? 'sin-perfil'} />;
}

function Alta() {
  const miCuenta = useCuenta();
  const { perfil, sesion, actualizarPerfil } = useSesion();
  const previo = separarNombre(perfil?.nombre);
  const [paso, setPaso] = useState<Paso>('datos');
  const [nombre, setNombre] = useState(previo.nombre);
  const [apellido, setApellido] = useState(previo.apellido);
  const [ci, setCi] = useState(perfil?.ci ?? '');
  const [principal, setPrincipal] = useState<EstudiosElegidos | null>(null);
  const [otras, setOtras] = useState<EstudiosElegidos[]>([]);
  const [varias, setVarias] = useState<boolean | null>(null);
  const [problema, setProblema] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  /** Planes que un intento anterior de esta alta ya guardó en la lista (el perfil falló después). */
  const enLista = useRef<string[]>([]);

  useEffect(() => {
    let vigente = true;
    hayVariasCarreras().then((v) => vigente && setVarias(v), () => undefined);
    return () => {
      vigente = false;
    };
  }, []);

  const todas = principal ? [principal, ...otras] : otras;
  const pasos: Paso[] = varias ? ['datos', 'estudios', 'otra'] : ['datos', 'estudios'];
  const numero = Math.min(pasos.indexOf(paso === 'otra-elegir' ? 'otra' : paso) + 1, pasos.length);

  const terminar = async (lista: EstudiosElegidos[]) => {
    const [primera] = lista;
    if (!primera || !sesion) return;
    setGuardando(true);
    setError(null);
    // La lista primero: si falla, no se sale del alta y se puede reintentar (guardar dos veces no duplica).
    let e: string | null = null;
    if (varias) {
      const planes = lista.map((x) => x.planId);
      // Si en un intento anterior se guardó una carrera y ahora eligió otra, esa se saca: no puede quedar como segunda.
      e = await descartarDeLista(miCuenta, sesion.user.id, enLista.current.filter((p) => !planes.includes(p)));
      if (!e) {
        enLista.current = planes;
        e = await guardarEnLista(miCuenta, sesion.user.id, lista.map((x) => ({ carrera_id: x.carreraId, plan_id: x.planId, anio_ingreso: x.anio })));
      }
    }
    if (!e) {
      e = await actualizarPerfil({
        nombre: unirNombre(nombre, apellido) || null,
        ci: normalizarCi(ci) || null,
        carrera_id: primera.carreraId,
        plan_id: primera.planId,
        anio_ingreso: primera.anio,
      });
    }
    setGuardando(false);
    setError(e);
  };

  const sigueDatos = () => {
    const p = problemaDatosPersonales({ nombre, apellido, ci });
    setProblema(p);
    if (!p) setPaso('estudios');
  };

  const titulos: Record<Paso, [string, string]> = {
    datos: ['Contanos quién sos', 'Así te reconocemos en la app'],
    estudios: ['Contanos qué estudiás', 'Con esto armamos tu malla y tu progreso'],
    otra: ['¿Llevás otra carrera?', 'Podés cargar otra y cambiar entre ellas'],
    'otra-elegir': ['Tu otra carrera', 'Elegí la carrera y el plan'],
  };

  return (
    <Pantalla cabecera={<CabeceraMarca titulo={titulos[paso][0]} sub={titulos[paso][1]} compacta sinPerfil />}>
      <View style={{ flexDirection: 'row', gap: 6, marginTop: espacio.l, marginBottom: espacio.s }} accessibilityLabel={`Paso ${numero} de ${pasos.length}`}>
        {pasos.map((p, i) => (
          <View key={p} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < numero ? fondos.marino : fondos.linea }} />
        ))}
      </View>

      <Cambia clave={paso}>
      {paso === 'datos' && (
        <>
          <Seccion>Tus datos</Seccion>
          <Campo etiqueta="Nombre" value={nombre} onChangeText={setNombre} autoComplete="given-name" textContentType="givenName" autoCapitalize="words" maxLength={59} />
          <Campo etiqueta="Apellido" value={apellido} onChangeText={setApellido} autoComplete="family-name" textContentType="familyName" autoCapitalize="words" maxLength={60} />
          <Campo etiqueta="Cédula de identidad (opcional)" ayuda="Se usa para tu carnet de socio. Podés cargarla después." value={ci} onChangeText={setCi} keyboardType="number-pad" maxLength={14} placeholder="Ej.: 4.555.666" />
          <Mensaje texto={problema} />
          <Boton texto="Seguir" icono="arrow-forward" onPress={sigueDatos} estilo={{ marginTop: espacio.l }} />
        </>
      )}

      {paso === 'estudios' && (
        <ElegirPlan
          modo="paso"
          inicial={principal}
          textoBoton={varias === false ? 'Empezar' : 'Seguir'}
          onCancelar={() => setPaso('datos')}
          onListo={async (e) => {
            setPrincipal(e);
            // Si cambió la carrera principal, las otras no pueden repetirla.
            setOtras(otras.filter((o) => o.planId !== e.planId));
            // Si todavía no se sabe si se pueden cargar varias, se averigua acá: no se saltea la pregunta por una mala conexión.
            let hay = varias;
            if (hay === null) {
              try {
                hay = await hayVariasCarreras();
                setVarias(hay);
              } catch {
                return setError('No pudimos revisar tu conexión. Probá de nuevo.');
              }
            }
            setError(null);
            if (hay) setPaso('otra');
            else await terminar([e]);
          }}
        />
      )}

      {paso === 'otra' && (
        <>
          <Seccion>Tus carreras</Seccion>
          {todas.map((c, i) => (
            <View key={c.planId}>
              <Opcion icono="school-outline" texto={c.carreraNombre} detalle={[c.planNombre, c.anio ? `ingreso ${c.anio}` : null, i === 0 ? 'la que vas a ver primero' : null].filter(Boolean).join(' - ')} elegida={i === 0} onPress={() => undefined} />
              {i > 0 && (
                <Boton texto="Quitar" variante="suave" compacto icono="close" onPress={() => setOtras(otras.filter((o) => o.planId !== c.planId))} deshabilitado={guardando} estilo={{ alignSelf: 'flex-end', marginBottom: espacio.s }} />
              )}
            </View>
          ))}
          <Text style={{ fontFamily: fuentes.regular, fontSize: 13, color: colores.textoSuave, marginTop: espacio.s }}>
            Si llevás dos carreras a la vez, cargá la otra ahora. Después las cambiás con un toque desde Inicio o tu perfil, y cada una guarda sus propias materias y notas.
          </Text>
          <Mensaje texto={error} />
          {todas.length < TOPE_CARRERAS && (
            <Boton texto="Sí, cargar otra carrera" variante="secundario" icono="add" onPress={() => setPaso('otra-elegir')} deshabilitado={guardando} estilo={{ marginTop: espacio.l }} />
          )}
          <Boton texto="No, empezar" icono="arrow-forward" onPress={() => terminar(todas)} cargando={guardando} estilo={{ marginTop: espacio.s }} />
          <Boton texto="Volver" variante="fantasma" onPress={() => setPaso('estudios')} deshabilitado={guardando} />
        </>
      )}

      {paso === 'otra-elegir' && (
        <ElegirPlan
          modo="paso"
          textoBoton="Agregar"
          excluirPlanes={todas.map((c) => c.planId)}
          pasoSiguiente="¿No sabés cuál es tu plan? Fijate en tu año de ingreso o preguntá en el CEQ."
          onCancelar={() => setPaso('otra')}
          onListo={(e) => {
            if (!todas.some((c) => c.planId === e.planId)) setOtras([...otras, e]);
            setPaso('otra');
          }}
        />
      )}

      </Cambia>
      {paso !== 'otra' && paso !== 'otra-elegir' && <Mensaje texto={error} />}
      <Boton texto="Cerrar sesión" variante="fantasma" onPress={async () => setError(await salir(miCuenta))} deshabilitado={guardando} />
      <Text style={{ fontFamily: fuentes.regular, fontSize: 11, color: colores.textoTenue, textAlign: 'center', marginTop: espacio.m }}>CEQ - FCQ</Text>
    </Pantalla>
  );
}
