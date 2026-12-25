import { textoApp } from '../lib/ajustes-app';
import Constants from 'expo-constants';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform, Switch, Text, View } from 'react-native';
import { Boton, BotonIcono, CabeceraMarca, Fila, Mensaje, Pantalla, Seccion, Tarjeta } from '../components/ui';
import { useSesion } from '../context/SesionProvider';
import { db, MODO_DEMO } from '../datos/demo';
import { eliminarCuenta, salir } from '../lib/auth';
import { CORREO_CONTACTO } from '../lib/legal';
import { Confirmacion } from '../components/Confirmacion';
import { HojaGlosario } from '../components/Glosario';
import { estadoPermiso, pedirPermisoAlActivar, registrarEsteCelular, type EstadoRegistro } from '../lib/notificaciones';
import type { EstadoPermiso } from '../lib/permiso-notificaciones';
import { activarBiometria, biometriaDisponible, desactivarBiometria, modoActivo } from '../lib/biometria';
import { modoParaActivar, type ModoDesbloqueo } from '../lib/desbloqueo';
import { pinActivo } from '../lib/pinGuardado';
import { metodosDeCuenta } from '../lib/recuperacion';
import { supabase } from '../lib/supabase';
import { colores, espacio, fondos, fuentes } from '../tema';
import { useTema } from '../context/TemaProvider';
import { useRecorrido } from '../context/RecorridoProvider';
import { textoVersion } from '../lib/version';

const volver = () => (router.canGoBack() ? router.back() : router.replace('/'));

/** El mismo correo que ya aparece en los mensajes de error de la app. */
/** Mismo correo que la política y los términos. */
const CORREO_SOPORTE = CORREO_CONTACTO;
const VERSION_APP = textoVersion(Constants.expoConfig?.version, process.env.EXPO_PUBLIC_COMPILACION);

export default function Perfil() {
  const { preferencia, cambiarPreferencia: cambiarTema, oscuro } = useTema();
  const { sesion, perfil, actualizarPerfil } = useSesion();
  const recorrido = useRecorrido();
  const [carrera, setCarrera] = useState<string | null>(null);
  const [plan, setPlan] = useState<string | null>(null);
  const [bio, setBio] = useState<{ modo: ModoDesbloqueo | null; nombre: string; activa: boolean } | null>(null);
  const [conPin, setConPin] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorSalir, setErrorSalir] = useState<string | null>(null);
  const [push, setPush] = useState<EstadoRegistro | null>(null);
  /** Si todavía se puede mostrar el cartel del permiso (B5: ya no se pide al entrar). */
  const [permiso, setPermiso] = useState<EstadoPermiso | null>(null);
  const [borrando, setBorrando] = useState(false);
  const [glosario, setGlosario] = useState(false);
  const [preguntaSalir, setPreguntaSalir] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  const [preguntaBorrar, setPreguntaBorrar] = useState(false);
  const enCursoBorrar = useRef(false);
  // Solo las cuentas creadas con correo tienen contraseña propia (las de Google usan la de Google).
  const conClave = MODO_DEMO || metodosDeCuenta(sesion?.user).clave;

  const borrarDeVerdad = async () => {
    if (enCursoBorrar.current) return;
    enCursoBorrar.current = true;
    setBorrando(true);
    let err: string | null = null;
    try {
      err = await eliminarCuenta();
    } catch {
      err = 'No se pudo borrar la cuenta. Probá de nuevo o escribí a informatica@ceq-una.com.';
    } finally {
      enCursoBorrar.current = false;
      setBorrando(false);
      setPreguntaBorrar(false);
    }
    if (err) setError(err);
  };

  // La ventana queda abierta (con el botón girando) hasta que termina: si falla, se cierra y aparece el error.
  // `enCurso` frena un segundo toque antes de que el botón llegue a mostrarse girando.
  const enCurso = useRef(false);
  const cerrarSesion = async () => {
    if (enCurso.current) return;
    enCurso.current = true;
    setSaliendo(true);
    let err: string | null = null;
    try {
      err = await salir();
    } catch {
      err = 'No pudimos cerrar la sesión: revisá tu conexión e intentá de nuevo.';
    } finally {
      enCurso.current = false;
      setSaliendo(false);
      setPreguntaSalir(false);
    }
    setErrorSalir(err);
  };

  const pedirBorrarCuenta = () => {
    if (MODO_DEMO) return;
    setError(null);
    setPreguntaBorrar(true);
  };

  // Sin pedir permiso: solo saber si este celular ya recibe notificaciones.
  useEffect(() => {
    registrarEsteCelular({ pedirPermiso: false }).then(setPush).catch(() => setPush('error'));
    estadoPermiso().then(setPermiso).catch(() => setPermiso(null));
  }, []);

  const activarNotificaciones = async () => {
    setPush(await pedirPermisoAlActivar().catch(() => 'error' as const));
    setPermiso(await estadoPermiso().catch(() => null));
  };

  const cambiarPreferencia = async (campo: 'notif_avisos' | 'notif_recordatorios', valor: boolean) => {
    setError(await actualizarPerfil({ [campo]: valor }));
    if (valor && push !== 'activo') await activarNotificaciones();
  };

  useEffect(() => {
    (async () => {
      const [d, activo] = await Promise.all([biometriaDisponible(), modoActivo()]);
      const modo = modoParaActivar(d);
      // La huella que ya no está en el dispositivo no cuenta como bloqueo de pantalla activado.
      setBio({ modo, nombre: d.nombre, activa: modo === 'pantalla' ? activo === 'pantalla' : activo != null });
    })().catch(() => setBio({ modo: null, nombre: 'huella', activa: false }));
  }, []);

  // Al volver de crear, cambiar o quitar el PIN.
  useFocusEffect(
    useCallback(() => {
      pinActivo().then(setConPin).catch(() => setConPin(false));
    }, []),
  );

  const [falloSituacion, setFalloSituacion] = useState(false);
  const [intentoSituacion, setIntentoSituacion] = useState(0);
  useEffect(() => {
    if (MODO_DEMO) {
      setCarrera(db.carreras.find((c) => c.id === perfil?.carrera_id)?.nombre ?? null);
      setPlan(db.planes.find((p) => p.id === perfil?.plan_id)?.nombre ?? null);
      return;
    }
    // Si falla (sin internet), se avisa y se ofrece reintentar en vez de quedar en "…".
    setFalloSituacion(false);
    const fallo = () => setFalloSituacion(true);
    if (perfil?.carrera_id) {
      supabase.from('carreras').select('nombre').eq('id', perfil.carrera_id).maybeSingle()
        .then(({ data, error: e }) => (e ? fallo() : setCarrera(data?.nombre ?? null)), fallo);
    }
    if (perfil?.plan_id) {
      supabase.from('planes').select('nombre').eq('id', perfil.plan_id).maybeSingle()
        .then(({ data, error: e }) => (e ? fallo() : setPlan(data?.nombre ?? null)), fallo);
    }
  }, [perfil?.carrera_id, perfil?.plan_id, intentoSituacion]);

  const cambiarBio = async (valor: boolean) => {
    setError(null);
    if (valor) {
      const ok = await activarBiometria(bio?.modo ?? 'biometria');
      if (!ok) setError('No se pudo verificar tu identidad.');
      setBio((b) => b && { ...b, activa: ok });
    } else {
      await desactivarBiometria();
      setBio((b) => b && { ...b, activa: false });
    }
  };

  /** El dispositivo no le presta huella ni rostro a la app: se usa su bloqueo de pantalla. */
  const conPantalla = bio?.modo === 'pantalla';
  const tituloBio = `Desbloquear con ${conPantalla ? 'el bloqueo de pantalla' : bio?.nombre ?? 'huella'}`;

  const inicial = (perfil?.nombre?.trim().split(/ +/).slice(0,2).map(n=>n[0]).join('') || sesion?.user.email?.[0] || '?').toUpperCase();

  return (
    <Pantalla
      cabecera={
        <CabeceraMarca titulo={textoApp('perfil.titulo')} compacta sinPerfil derecha={<BotonIcono icono="close" etiqueta="Cerrar perfil" plano onPress={volver} />}>
          <View style={{ alignItems: 'center', gap: 10, marginTop: espacio.s }}>
            <View style={{ width: 78, height: 78, borderRadius: 28, backgroundColor: fondos.superficieBlanca, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: fuentes.bold, fontSize: 32, color: colores.marino }}>{inicial}</Text>
            </View>
            <View style={{alignItems:"center"}}>
              <Text style={{ fontFamily: fuentes.bold, fontSize: 24, color: colores.marinoOscuro }} numberOfLines={2}>{perfil?.nombre ?? 'Sin nombre'}</Text>
              <Text style={{ fontFamily: fuentes.regular, fontSize: 14, color: colores.marinoOscuro, marginTop: 2 }} numberOfLines={1}>{carrera ?? sesion?.user.email}</Text>
            </View>
          </View>
        </CabeceraMarca>
      }
    >
      <Tarjeta estilo={{ paddingVertical: espacio.xs, marginTop: -espacio.m }}>
        <Fila icono="stats-chart-outline" titulo="Mi progreso académico" onPress={() => router.push('/estadisticas')} ultima />
      </Tarjeta>
      <Seccion>Apariencia</Seccion>
      <Tarjeta estilo={{paddingVertical:4}}>
        <Fila
          icono="moon-outline"
          titulo="Modo oscuro"
          detalle={preferencia === 'sistema' ? 'Ahora sigue el modo de tu celular.' : 'Elegido por vos. Tocá "Usar el modo del celular" para volver.'}
          derecha={<Interruptor valor={oscuro} onCambio={(v) => cambiarTema(v ? 'oscuro' : 'claro')} etiqueta="Modo oscuro" />}
        />
        {preferencia !== 'sistema' && (
          <Fila icono="phone-portrait-outline" titulo="Usar el modo del celular" onPress={() => cambiarTema('sistema')} />
        )}
      </Tarjeta>
      <Seccion>Ayuda y contacto</Seccion>
      <Tarjeta estilo={{paddingVertical:4}}>
        <Fila
          icono="help-circle-outline"
          titulo="Recorrido de bienvenida"
          detalle="Ver de nuevo cómo se usa la app"
          onPress={() => {
            // Se vuelve a las pestañas y ahí se abre el recorrido.
            if (router.canGoBack()) router.back();
            else router.replace('/');
            // Un momento después, cuando el perfil ya se cerró: así la ventana no se pierde en la transición.
            setTimeout(() => recorrido.iniciar(), 350);
          }}
        />
        <Fila icono="book-outline" titulo="Glosario de términos" detalle="Qué significan firma, Regu, Recu y otros" onPress={() => setGlosario(true)} />
        <Fila
          icono="mail-outline"
          titulo="Escribir al CEQ"
          detalle={`Dudas o problemas con la app: ${CORREO_SOPORTE}`}
          onPress={() => Linking.openURL(`mailto:${CORREO_SOPORTE}?subject=${encodeURIComponent(`Portal FCQ ${VERSION_APP}`)}`).catch(() => setErrorSalir(`Escribinos a ${CORREO_SOPORTE}.`))}
        />
      </Tarjeta>
      <Seccion>Privacidad y cuenta</Seccion>
      <Tarjeta estilo={{paddingVertical:4}}>
        <Fila icono="shield-checkmark-outline" titulo="Política de privacidad" detalle="Qué datos usa la app y quién los ve" onPress={() => router.push('/privacidad')} />
        <Fila icono="document-text-outline" titulo="Términos y condiciones" detalle="Las reglas para usar Portal FCQ" onPress={() => router.push('/terminos')} />
        <Fila
          icono="log-out-outline"
          titulo="Cerrar sesión"
          onPress={() => { setErrorSalir(null); setPreguntaSalir(true); }}
          ultima
        />
      </Tarjeta>
      <Mensaje texto={errorSalir} />
      <HojaGlosario visible={glosario} onCerrar={() => setGlosario(false)} />
      <Confirmacion
        visible={preguntaSalir}
        icono="log-out-outline"
        titulo="¿Cerrar sesión?"
        detalle="Para volver a entrar vas a necesitar tu correo y contraseña, o tu cuenta de Google."
        textoBoton="Cerrar sesión"
        cargando={saliendo}
        onCancelar={() => setPreguntaSalir(false)}
        onConfirmar={cerrarSesion}
      />

      <Seccion icono="school-outline" estilo={{ marginTop: espacio.l }}>Situación académica</Seccion>
      <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
        <Fila icono="school-outline" titulo={carrera ?? (falloSituacion ? 'No pudimos cargarla' : '…')} detalle="Carrera" />
        <Fila icono="git-network-outline" titulo={plan ?? (falloSituacion ? 'No pudimos cargarlo' : '…')} detalle="Plan de estudios" />
        {falloSituacion && (!carrera || !plan) ? (
          <Fila icono="refresh-outline" titulo="Reintentar" detalle="Revisá tu conexión" onPress={() => setIntentoSituacion((n) => n + 1)} />
        ) : null}
        <Fila icono="calendar-outline" titulo={perfil?.anio_ingreso ? String(perfil.anio_ingreso) : 'Sin cargar'} detalle="Año de ingreso" ultima />
      </Tarjeta>
      <Boton
        texto="Cambiar carrera o plan"
        variante="secundario"
        icono="swap-horizontal"
        // Abre la elección aparte: el plan de ahora sigue hasta que se guarde otro.
        onPress={() => router.push('/cambiar-plan')}
      />

      {perfil?.rol === 'validador' && (
        <>
          <Seccion icono="qr-code-outline" estilo={{ marginTop: espacio.xl }}>CEQ</Seccion>
          <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
            <Fila icono="qr-code-outline" titulo="Consultar vigencia de un carnet" detalle="Escanear el QR de un socio para ver si está al día" onPress={() => router.push('/verificar')} ultima />
          </Tarjeta>
        </>
      )}

      {perfil?.rol === 'admin' && (
        <>
          <Seccion icono="construct-outline" estilo={{ marginTop: espacio.xl }}>Administración</Seccion>
          <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
            <Fila icono="construct-outline" titulo="Panel del CEQ" detalle="Socios, avisos, notificaciones, encuestas y sugerencias" onPress={() => router.push('/admin')} ultima />
          </Tarjeta>
        </>
      )}

      <Seccion icono="notifications-outline" estilo={{ marginTop: espacio.xl }}>Notificaciones</Seccion>
      {/* Arriba de los interruptores: con el permiso bloqueado no llega nada aunque estén prendidos (auditoría de Codex, T5). */}
      {push === 'sin_permiso' && permiso === 'sin_pedir' ? (
        <Boton texto="Activar notificaciones en este celular" variante="secundario" compacto icono="notifications-outline" onPress={activarNotificaciones} estilo={{ marginBottom: espacio.s }} />
      ) : push === 'sin_permiso' && (
        <>
          <Mensaje tipo="info" texto="Este celular tiene las notificaciones de la app apagadas: aunque prendas estas opciones, no te llega nada. Activalas en los ajustes del teléfono." />
          {Platform.OS !== 'web' && <Boton texto="Abrir ajustes" variante="fantasma" compacto icono="settings-outline" onPress={() => Linking.openSettings()} />}
        </>
      )}
      <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
        <Fila
          icono="megaphone-outline"
          titulo="Avisos del CEQ"
          detalle="Comunicados, fechas importantes y novedades."
          derecha={<Interruptor valor={perfil?.notif_avisos ?? true} onCambio={(v) => cambiarPreferencia('notif_avisos', v)} etiqueta="Avisos del CEQ" />}
        />
        <Fila
          icono="alarm-outline"
          titulo="Recordatorios de mi agenda"
          detalle="Un aviso antes de cada parcial, final o entrega que cargues."
          derecha={<Interruptor valor={perfil?.notif_recordatorios ?? true} onCambio={(v) => cambiarPreferencia('notif_recordatorios', v)} etiqueta="Recordatorios de mi agenda" />}
          ultima
        />
      </Tarjeta>
      {push === 'sin_servicios' && (
        <Mensaje tipo="info" texto="Este celular no tiene los servicios de Google, así que no puede recibir notificaciones. Los avisos y tus fechas siguen apareciendo en la app." />
      )}
      {push === 'error' && <Mensaje tipo="info" texto="No pudimos activar las notificaciones en este celular. Probá de nuevo más tarde." />}

      <Seccion icono="lock-closed-outline" estilo={{ marginTop: espacio.xl }}>{textoApp('perfil.seguridad')}</Seccion>
      <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
        {bio && !bio.modo ? (
          <Fila key="bio-no" icono="finger-print" titulo="Desbloqueo biométrico" detalle="Este dispositivo no tiene huella, rostro ni bloqueo de pantalla que la app pueda usar. Podés usar un PIN." />
        ) : (
          <Fila
            key="bio-si"
            icono={conPantalla ? 'lock-closed-outline' : 'finger-print'}
            titulo={tituloBio}
            detalle={conPantalla
              ? 'Pide el PIN, patrón o contraseña de este dispositivo. No encontramos huella ni rostro que la app pueda usar.'
              : 'Tus datos biométricos nunca salen del celular.'}
            derecha={
              <Switch
                value={bio?.activa ?? false}
                onValueChange={cambiarBio}
                disabled={!bio}
                accessibilityLabel={tituloBio}
                trackColor={{ true: fondos.marino, false: colores.linea }}
                thumbColor={colores.blanco}
                {...pulgarWeb}
              />
            }
          />
        )}
        <Fila
          icono="keypad-outline"
          titulo="PIN de la app"
          detalle={bio?.activa ? (conPantalla ? 'Un PIN aparte, solo para la app. Sirve además del bloqueo de pantalla.' : 'Para entrar si la huella no funciona, o en vez de ella.') : 'Pide un PIN de 4 a 6 números al abrir la app en este dispositivo.'}
          derecha={
            <Switch
              value={conPin ?? false}
              onValueChange={(v) => router.push(v ? '/pin?modo=crear' : '/pin?modo=quitar')}
              disabled={conPin == null}
              accessibilityLabel="PIN de la app"
              {...pulgarWeb}
              trackColor={{ true: fondos.marino, false: colores.linea }}
              thumbColor={colores.blanco}
            />
          }
          ultima={!conPin && !conClave}
        />
        {conPin && <Fila icono="create-outline" titulo="Cambiar PIN" onPress={() => router.push('/pin?modo=cambiar')} ultima={!conClave} />}
        {conClave && (
          <Fila icono="key-outline" titulo="Cambiar contraseña" detalle="La de tu cuenta con correo." onPress={() => router.push('/auth/restablecer?modo=cambiar')} ultima />
        )}
      </Tarjeta>

      <Mensaje texto={error} />
      {!MODO_DEMO && <Boton texto="Eliminar mi cuenta" variante="fantasma" icono="trash-outline" onPress={pedirBorrarCuenta} cargando={borrando} estilo={{ marginTop: espacio.xl }} />}
      <Confirmacion
        visible={preguntaBorrar}
        icono="trash-outline"
        tono="peligro"
        titulo="¿Eliminar tu cuenta?"
        detalle="Se borran tu perfil, tus materias, notas, finales y agenda. No se puede deshacer."
        textoBoton="Eliminar"
        cargando={borrando}
        onCancelar={() => setPreguntaBorrar(false)}
        onConfirmar={borrarDeVerdad}
      />
      <Text style={{ fontFamily: fuentes.regular, fontSize: 11.5, color: colores.textoTenue, textAlign: 'center', marginTop: espacio.l }}>
        Portal FCQ - CEQ y representantes estudiantiles{VERSION_APP ? `\nVersión ${VERSION_APP}` : ''}
      </Text>
    </Pantalla>
  );
}

/** En la web el interruptor encendido usa un verde agua por defecto: lo dejamos blanco. */
const pulgarWeb = { activeThumbColor: '#FFFFFF' } as object;

function Interruptor({ valor, onCambio, etiqueta }: { valor: boolean; onCambio: (v: boolean) => void; etiqueta: string }) {
  return (
    <Switch
      value={valor}
      onValueChange={onCambio}
      accessibilityLabel={etiqueta}
      trackColor={{ true: fondos.marino, false: colores.linea }}
      thumbColor={colores.blanco}
      {...pulgarWeb}
    />
  );
}
