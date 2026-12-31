import { textoApp } from '../lib/ajustes-app';
import Constants from 'expo-constants';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform, Switch, Text, View } from 'react-native';
import { Boton, BotonIcono, CabeceraMarca, Fila, Mensaje, Pantalla, Seccion, Tarjeta } from '../components/ui';
import { useSesion } from '../context/SesionProvider';
import { MODO_DEMO } from '../datos/demo';
import { eliminarCuenta, salir } from '../lib/auth';
import { CORREO_CONTACTO } from '../lib/legal';
import { Confirmacion } from '../components/Confirmacion';
import { MisCarreras, useMisCarreras } from '../components/MisCarreras';
import { HojaGlosario } from '../components/Glosario';
import { ActivarAvisos } from '../components/ActivarAvisos';
import { estadoPermiso, pedirPermisoAlActivar, registrarEsteCelular, type EstadoRegistro } from '../lib/notificaciones';
import type { EstadoPermiso } from '../lib/permiso-notificaciones';
import { activarBiometria, biometriaActiva, biometriaDisponible, desactivarBiometria } from '../lib/biometria';
import { pinActivo } from '../lib/pinGuardado';
import { metodosDeCuenta } from '../lib/recuperacion';
import { colores, espacio, fondos, fuentes } from '../tema';
import { useInterruptorOscuro, useTema } from '../context/TemaProvider';
import { useRecorrido } from '../context/RecorridoProvider';
import { textoVersion } from '../lib/version';
import { useCuenta } from '../components/useCuenta';
import { abrirPantalla, volverA } from '../components/Transformacion';
import { ES_COMPUTADORA } from '../lib/almacen-web';
import { WEB_ESTUDIANTES } from '../lib/version-web';
import { HojaAgregarAInicio, sePuedeAgregar } from '../components/AgregarAInicio';

const volver = () => volverA('/');

/** El mismo correo que ya aparece en los mensajes de error de la app. */
/** Mismo correo que la política y los términos. */
const CORREO_SOPORTE = CORREO_CONTACTO;
const VERSION_APP = textoVersion(Constants.expoConfig?.version, process.env.EXPO_PUBLIC_COMPILACION);

export default function Perfil() {
  const miCuenta = useCuenta();
  const { preferencia, cambiarPreferencia: cambiarTema } = useTema();
  const oscuro = useInterruptorOscuro();
  const { sesion, perfil, actualizarPerfil } = useSesion();
  const recorrido = useRecorrido();
  const misCarreras = useMisCarreras();
  const carrera = misCarreras.lista?.find((c) => c.activa)?.carreraNombre;
  const [bio, setBio] = useState<{ disponible: boolean; nombre: string; activa: boolean } | null>(null);
  const [conPin, setConPin] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Cada error va al lado de lo que falló: la pantalla es larga.
  const [errorNotif, setErrorNotif] = useState<string | null>(null);
  const [errorSalir, setErrorSalir] = useState<string | null>(null);
  const [errorBorrar, setErrorBorrar] = useState<string | null>(null);
  const [push, setPush] = useState<EstadoRegistro | null>(null);
  /** Si todavía se puede mostrar el cartel del permiso (B5: ya no se pide al entrar). */
  const [permiso, setPermiso] = useState<EstadoPermiso | null>(null);
  const [borrando, setBorrando] = useState(false);
  const [glosario, setGlosario] = useState(false);
  const [agregar, setAgregar] = useState(false);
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
      err = await eliminarCuenta(miCuenta);
    } catch {
      err = 'No se pudo borrar la cuenta. Probá de nuevo o escribí a informatica@ceq-una.com.';
    } finally {
      enCursoBorrar.current = false;
      setBorrando(false);
      setPreguntaBorrar(false);
    }
    if (err) setErrorBorrar(err);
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
      err = await salir(miCuenta);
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
    setErrorBorrar(null);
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
    setErrorNotif(await actualizarPerfil({ [campo]: valor }));
    if (valor && push !== 'activo') await activarNotificaciones();
  };

  useEffect(() => {
    (async () => {
      const [d, activa] = await Promise.all([biometriaDisponible(), biometriaActiva()]);
      setBio({ ...d, activa });
    })().catch(() => setBio({ disponible: false, nombre: 'huella', activa: false }));
  }, []);

  // Al volver de crear, cambiar o quitar el PIN.
  useFocusEffect(
    useCallback(() => {
      pinActivo().then(setConPin).catch(() => setConPin(false));
    }, []),
  );

  const cambiarBio = async (valor: boolean) => {
    setError(null);
    if (valor) {
      const ok = await activarBiometria();
      if (!ok) setError('No se pudo verificar tu identidad.');
      setBio((b) => b && { ...b, activa: ok });
    } else {
      await desactivarBiometria();
      setBio((b) => b && { ...b, activa: false });
    }
  };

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
      <MisCarreras {...misCarreras} />

      {perfil?.rol === 'validador' && (
        <>
          <Seccion>CEQ</Seccion>
          <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
            <Fila icono="qr-code-outline" titulo="Consultar vigencia de un carnet" detalle={WEB_ESTUDIANTES ? 'Con el número de cédula del socio' : 'Escanear el QR de un socio para ver si está al día'} onPress={() => abrirPantalla('/verificar')} ultima />
          </Tarjeta>
        </>
      )}

      {/* El panel no está en la versión web para estudiantes. */}
      {perfil?.rol === 'admin' && !WEB_ESTUDIANTES && (
        <>
          <Seccion>Administración</Seccion>
          <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
            <Fila icono="construct-outline" titulo="Panel del CEQ" detalle="Socios, avisos, notificaciones, encuestas y sugerencias" onPress={() => abrirPantalla('/admin')} ultima />
          </Tarjeta>
        </>
      )}

      <Seccion>Notificaciones</Seccion>
      {/* Arriba de los interruptores: con el permiso bloqueado no llega nada aunque estén prendidos (auditoría de Codex, T5). */}
      {WEB_ESTUDIANTES ? <ActivarAvisos onListo={setPush} /> : push === 'sin_permiso' && permiso === 'sin_pedir' ? (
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
      {push === 'por_la_app' && <Mensaje tipo="info" texto="En esta cuenta las notificaciones ya te llegan por la app de Android, así que la página no las repite." />}
      <Mensaje texto={errorNotif} />

      <Seccion>{textoApp('perfil.seguridad')}</Seccion>
      <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
        {/* Un navegador no da la huella ni el rostro para esto. */}
        {WEB_ESTUDIANTES ? null : bio && !bio.disponible ? (
          <Fila key="bio-no" icono="finger-print" titulo="Desbloqueo biométrico" detalle="Este dispositivo no tiene huella ni rostro configurados. Podés usar un PIN." />
        ) : (
          <Fila
            key="bio-si"
            icono="finger-print"
            titulo={`Desbloquear con ${bio?.nombre ?? 'huella'}`}
            detalle="Tus datos biométricos nunca salen del celular."
            derecha={
              <Switch
                value={bio?.activa ?? false}
                onValueChange={cambiarBio}
                disabled={!bio}
                accessibilityLabel={`Desbloquear con ${bio?.nombre ?? 'huella'}`}
                trackColor={{ true: fondos.marino, false: colores.linea }}
                thumbColor={colores.blanco}
                {...pulgarWeb}
              />
            }
          />
        )}
        {ES_COMPUTADORA ? (
          <Fila icono="desktop-outline" titulo="Estás en una computadora" detalle="Si la usa otra persona, cerrá la sesión al terminar." ultima={!conClave} />
        ) : (
        <Fila
          icono="keypad-outline"
          titulo="PIN de la app"
          detalle={bio?.activa ? 'Para entrar si la huella no funciona, o en vez de ella.' : 'Pide un PIN de 4 a 6 números al abrir la app en este dispositivo.'}
          derecha={
            <Switch
              value={conPin ?? false}
              onValueChange={(v) => abrirPantalla(v ? '/pin?modo=crear' : '/pin?modo=quitar')}
              disabled={conPin == null}
              accessibilityLabel="PIN de la app"
              {...pulgarWeb}
              trackColor={{ true: fondos.marino, false: colores.linea }}
              thumbColor={colores.blanco}
            />
          }
          ultima={!conPin && !conClave}
        />
        )}
        {conPin && <Fila icono="create-outline" titulo="Cambiar PIN" onPress={() => abrirPantalla('/pin?modo=cambiar')} ultima={!conClave} />}
        {conClave && (
          <Fila icono="key-outline" titulo="Cambiar contraseña" detalle="La de tu cuenta con correo." onPress={() => abrirPantalla('/auth/restablecer?modo=cambiar')} ultima />
        )}
      </Tarjeta>
      <Mensaje texto={error} />

      <Seccion>Apariencia</Seccion>
      <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
        <Fila
          icono="moon-outline"
          titulo="Modo oscuro"
          detalle={preferencia === 'sistema' ? 'Ahora sigue el modo de tu celular.' : 'Elegido por vos. Tocá "Usar el modo del celular" para volver.'}
          derecha={<Interruptor valor={oscuro} onCambio={(v) => cambiarTema(v ? 'oscuro' : 'claro')} etiqueta="Modo oscuro" />}
          ultima={preferencia === 'sistema'}
        />
        {preferencia !== 'sistema' && (
          <Fila icono="phone-portrait-outline" titulo="Usar el modo del celular" onPress={() => cambiarTema('sistema')} ultima />
        )}
      </Tarjeta>

      <Seccion>Ayuda y contacto</Seccion>
      <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
        {sePuedeAgregar() && <Fila icono="phone-portrait-outline" titulo="Agregar a la pantalla de inicio" detalle="Para abrirla como una app en tu iPhone" onPress={() => setAgregar(true)} />}
        <Fila
          icono="help-circle-outline"
          titulo="Recorrido de bienvenida"
          detalle="Ver de nuevo cómo se usa la app"
          onPress={() => {
            // Se vuelve a las pestañas y ahí se abre el recorrido.
            volverA('/');
            // Un momento después, cuando el perfil ya se cerró: así la ventana no se pierde en la transición.
            setTimeout(() => recorrido.iniciar(), 900);
          }}
        />
        <Fila icono="book-outline" titulo="Glosario de términos" detalle="Qué significan firma, Regu, Recu y otros" onPress={() => setGlosario(true)} />
        <Fila
          icono="mail-outline"
          titulo="Escribir al CEQ"
          detalle={`Dudas o problemas con la app: ${CORREO_SOPORTE}`}
          onPress={() => Linking.openURL(`mailto:${CORREO_SOPORTE}?subject=${encodeURIComponent(`Portal FCQ ${VERSION_APP}`)}`).catch(() => setErrorSalir(`Escribinos a ${CORREO_SOPORTE}.`))}
          ultima
        />
      </Tarjeta>

      <Seccion>Privacidad y cuenta</Seccion>
      <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
        <Fila icono="shield-checkmark-outline" titulo="Política de privacidad" detalle="Qué datos usa la app y quién los ve" onPress={() => abrirPantalla('/privacidad')} />
        <Fila icono="document-text-outline" titulo="Términos y condiciones" detalle="Las reglas para usar Portal FCQ" onPress={() => abrirPantalla('/terminos')} />
        <Fila
          icono="log-out-outline"
          titulo="Cerrar sesión"
          onPress={() => { setErrorSalir(null); setPreguntaSalir(true); }}
          ultima
        />
      </Tarjeta>
      <Mensaje texto={errorSalir} />
      <HojaAgregarAInicio visible={agregar} onCerrar={() => setAgregar(false)} />
      <HojaGlosario visible={glosario} onCerrar={() => setGlosario(false)} />
      <Confirmacion
        visible={preguntaSalir}
        icono="log-out-outline"
        titulo="¿Cerrar sesión?"
        detalle={`Para volver a entrar vas a necesitar tu correo y contraseña, o tu cuenta de Google.${WEB_ESTUDIANTES ? ' Se borra lo que Portal FCQ guardó en este navegador.' : ''}${ES_COMPUTADORA ? ' Si entraste con Google, cerrá también tu cuenta de Google en esta computadora.' : ''}`}
        textoBoton="Cerrar sesión"
        cargando={saliendo}
        onCancelar={() => setPreguntaSalir(false)}
        onConfirmar={cerrarSesion}
      />
      {!MODO_DEMO && <Boton texto="Eliminar mi cuenta" variante="fantasma" icono="trash-outline" onPress={pedirBorrarCuenta} cargando={borrando} />}
      <Mensaje texto={errorBorrar} />
      <Confirmacion
        visible={preguntaBorrar}
        icono="trash-outline"
        tono="peligro"
        titulo="¿Eliminar tu cuenta?"
        detalle="Se borran tu perfil, tus materias, parciales, notas, finales y agenda. No se puede deshacer."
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
