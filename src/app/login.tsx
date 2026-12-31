import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, BackHandler, Easing, Keyboard, Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BotonProveedor } from '../components/BotonProveedor';
import { EnlacesLegales } from '../components/EnlacesLegales';
import { Aparecer, movimientoReducido, useReducido } from '../components/movimiento';
import { Resorte, Sacudir } from '../components/AnimacionesAcceso';
import Svg, { Path } from 'react-native-svg';
import { ArranqueActivo, Emblema, Marca, cieloCEQ } from '../components/Arranque';
import { Boton, Campo, EvitaTeclado, Mensaje, s, useBarraEstado } from '../components/ui';
import { NOMBRE_PROVEEDOR, problemaRegistro, type ModoAcceso, type Proveedor } from '../lib/acceso';
import { entrarConCorreo, entrarConGoogle, entrarConMicrosoft, pedirRecuperarClave, proveedoresDisponibles, reenviarConfirmacion, registrarseConCorreo } from '../lib/auth';
import { CORREO_SIN_CONFIRMAR } from '../lib/errores-acceso';
import { CLAVE_MINIMA, correoValido } from '../lib/recuperacion';
import { supabaseConfigurado } from '../lib/supabase';
import { ES_COMPUTADORA, mantenerSesion, sesionTemporal } from '../lib/almacen-web';
import { WEB_ESTUDIANTES } from '../lib/version-web';
import { INSTALACION } from '../lib/app-web';
import { AyudaDelIphone, sePuedeAgregar } from '../components/AgregarAInicio';
import { PegarCodigo } from '../components/EnlaceDelCorreo';
import { colores, crearEstilos, espacio, fuentes } from '../tema';
import { useTema } from '../context/TemaProvider';

const ENTRAR_CON: Record<Proveedor, () => Promise<string | null>> = { google: entrarConGoogle, microsoft: entrarConMicrosoft };

const nativo = Platform.OS !== 'web';
const azul = '#1870A8';

// Al abrir o cerrar una sección, los campos vecinos acompañan su altura real.
// Se desmontan los campos cerrados para excluirlos del teclado y del autocompletado.
function Desplegar({ abierto, children }: { abierto: boolean; children: ReactNode }) {
  const reducido = useReducido();
  const [montado, setMontado] = useState(abierto);
  const [alto, setAlto] = useState(0);
  const progreso = useRef(new Animated.Value(abierto ? 1 : 0)).current;
  useEffect(() => {
    if (abierto) setMontado(true);
    if (reducido) {
      progreso.setValue(abierto ? 1 : 0);
      setMontado(abierto);
      return;
    }
    const animacion = Animated.timing(progreso, {
      toValue: abierto ? 1 : 0, duration: abierto ? 540 : 410,
      easing: Easing.bezier(0.26, 0, 0.12, 1), useNativeDriver: false,
    });
    animacion.start(({ finished }) => {
      if (finished && !abierto) setMontado(false);
    });
    return () => animacion.stop();
  }, [abierto, progreso, reducido]);
  if (!montado && !abierto) return null;
  return (
    <Animated.View pointerEvents={abierto ? 'auto' : 'none'} accessibilityElementsHidden={!abierto}
      importantForAccessibility={abierto ? 'auto' : 'no-hide-descendants'}
      style={{ overflow: 'hidden', height: alto ? Animated.multiply(progreso, alto) : 0 }}>
      <Animated.View onLayout={e => setAlto(e.nativeEvent.layout.height)}
        style={{ position: 'absolute', left: 0, right: 0, top: 0, opacity: progreso,
          transform: [{ scaleX: progreso.interpolate({ inputRange: [0, 1], outputRange: [0.64, 1] }) },
            { translateY: progreso.interpolate({ inputRange: [0, 1], outputRange: [-18, 0] }) }] }}>
        {children}
      </Animated.View>
    </Animated.View>
  );
}

function EnviarEnlace({ enviado, espera, ocupado, valido, onPress }: {
  enviado: boolean; espera: number; ocupado: boolean; valido: boolean; onPress: () => void;
}) {
  const reducido = useReducido();
  const cerrado = enviado && espera > 0;
  const paso = useRef(new Animated.Value(cerrado ? 1 : 0)).current;
  const [ancho, setAncho] = useState(320);
  useEffect(() => {
    if (reducido) {
      paso.setValue(cerrado ? 1 : 0);
      return;
    }
    const animacion = Animated.timing(paso, {
      toValue: cerrado ? 1 : 0, duration: cerrado ? 920 : 310,
      easing: Easing.bezier(0.32, 0, 0.2, 1), useNativeDriver: nativo,
    });
    animacion.start();
    return () => animacion.stop();
  }, [cerrado, paso, reducido]);
  const interpolar = (inputRange: number[], outputRange: number[]) =>
    paso.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });
  const texto = ocupado ? 'Enviando…' : espera ? `Pedir otro enlace (en ${espera} s)` : enviado ? 'Pedir otro enlace' : 'Enviar enlace';
  return (
    <View onLayout={e => setAncho(e.nativeEvent.layout.width)} style={{ alignItems: 'center', paddingTop: 10 }}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={texto}
        disabled={!valido || ocupado || espera > 0} style={{ width: '100%', minHeight: 56, justifyContent: 'center', alignItems: 'center' }}>
        <Animated.View style={{ position: 'absolute', width: '100%', height: 56, borderRadius: 17,
          backgroundColor: '#1A7BB8', opacity: valido ? interpolar([0.6, 0.86], [1, 0]) : 0.55,
          transform: [{ scaleX: interpolar([0, 0.6], [1, 86 / Math.max(86, ancho)]) },
            { scaleY: interpolar([0, 0.6], [1, 0.76]) }] }} />
        <Animated.Text style={[est.etiqueta, { color: '#FFFFFF', opacity: interpolar([0, 0.25], [1, 0]) }]}>
          {cerrado ? 'Enviar enlace' : texto}
        </Animated.Text>
        <Animated.View pointerEvents="none" style={{ position: 'absolute', width: 88, height: 56,
          opacity: interpolar([0.42, 0.65], [0, 1]), transform: [{ scale: interpolar([0.42, 0.75, 1], [0.86, 1.08, 1]) }] }}>
          <Svg width={88} height={56}><Path fill={azul} d="M2 12L44 0L86 12V54H2Z" /></Svg>
          <Animated.View style={{ position: 'absolute', top: 10, left: 12,
            transform: [{ translateY: interpolar([0.58, 0.9, 1], [8, -23, -19]) }] }}>
            <Svg width={64} height={40}>
              <Path fill="#D0EFFF" d="M0 0H64V40H0Z" />
              <Path d="M22 15L29 22L43 9" fill="none" stroke={azul} strokeWidth={3} />
            </Svg>
          </Animated.View>
          <View style={{ position: 'absolute' }}>
            <Svg width={88} height={56}>
              <Path fill="#8FD0F3" d="M2 12L44 36L86 12V54H2Z" />
              <Path fill="#1A7BB8" d="M2 54L44 28L86 54Z" />
            </Svg>
          </View>
        </Animated.View>
      </Pressable>
      {cerrado && <Animated.Text style={[est.ayuda, { marginTop: 10, opacity: interpolar([0.68, 1], [0, 1]) }]}>{texto}</Animated.Text>}
    </View>
  );
}

/** En una computadora, que puede no ser suya: si no lo pide, la sesión no se mantiene (ver `almacen-web`). */
function MantenerSesion() {
  const [si, setSi] = useState(() => !sesionTemporal());
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: si }} accessibilityLabel="Mantener la sesión abierta en esta computadora"
      onPress={() => { mantenerSesion(!si); setSi(!si); }} style={est.mantener}>
      <Ionicons name={si ? 'checkbox' : 'square-outline'} size={22} color={azul} />
      <Text style={[s.filaDetalle, { flex: 1, color: colores.marinoOscuro }]}>Mantener la sesión abierta en esta computadora. Si es compartida, no lo marques y cerrá la sesión al terminar.</Text>
    </Pressable>
  );
}

export default function Login() {
  useTema();
  useBarraEstado('dark');
  const insets = useSafeAreaInsets();
  const arrancando = useContext(ArranqueActivo);
  const [modo, setModo] = useState<ModoAcceso>('portada');
  const [saliendo, setSaliendo] = useState<Exclude<ModoAcceso, 'portada'> | null>(null);
  const [origen, setOrigen] = useState<'entrar' | 'registro'>('entrar');
  const visitado = useRef(false);
  const frase = useRef(new Animated.Value(0)).current;
  const cambio = useRef(new Animated.Value(1)).current;
  const avance = useRef(new Animated.Value(0)).current;
  const entrada = useRef(new Animated.Value(movimientoReducido() ? 1 : 0)).current;
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const reducido = useReducido();
  const { height: alto, fontScale, width: ancho } = useWindowDimensions();
  const extra = Math.max(0, fontScale - 1) * 240 + (ancho < 370 ? 40 : 0);
  const alturaPortada = Math.min(760, Math.max(438, alto - insets.top - insets.bottom - 225)) + Math.max(0, fontScale - 1) * 240;
  const altoAyuda = INSTALACION.dentroDe ? 110 : sePuedeAgregar() ? 48 : 0;
  const altoTitulo = 139 + extra * 0.58;
  const altoFormulario = altoTitulo + 64 + extra * 0.42;
  const enPortada = modo === 'portada';
  const posicion = enPortada ? 0 : 1;

  useEffect(() => {
    if (arrancando) return;
    if (reducido || !enPortada) {
      entrada.setValue(1);
      return;
    }
    const animacion = Animated.timing(entrada, {
      toValue: 1, duration: 1240, easing: Easing.bezier(0.32, 0, 0.15, 1), useNativeDriver: nativo,
    });
    animacion.start();
    return () => animacion.stop();
  }, [arrancando, entrada, reducido, enPortada]);

  useEffect(() => {
    if (reducido) {
      avance.setValue(posicion);
      setSaliendo(null);
      return;
    }
    const animacion = Animated.timing(avance, {
      toValue: posicion, duration: 820, easing: Easing.bezier(0.46, 0, 0.15, 1), useNativeDriver: nativo,
    });
    animacion.start(({ finished }) => {
      if (finished) setSaliendo(null);
    });
    return () => animacion.stop();
  }, [avance, posicion, reducido]);

  useEffect(() => {
    if (arrancando) return;
    if (reducido || !enPortada) {
      visitado.current = true;
      frase.setValue(2);
      return;
    }
    const giro = (toValue: number) => Animated.timing(frase, {
      toValue, duration: 450, easing: Easing.bezier(.4, 0, .16, 1), useNativeDriver: nativo,
    });
    const secuencia = Animated.sequence([Animated.delay(1300), giro(1), Animated.delay(700), giro(2)]);
    if (!saliendo && !visitado.current) secuencia.start();
    return () => secuencia.stop();
  }, [arrancando, reducido, frase, enPortada, saliendo]);

  const [nombre, setNombre] = useState('');
  const [apellido, setApellido] = useState('');
  const [correo, setCorreo] = useState('');
  const [clave, setClave] = useState('');
  const [repetida, setRepetida] = useState('');
  const [verClave, setVerClave] = useState(false);
  const [cargando, setCargando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  /** Creó la cuenta y falta abrir el enlace del correo. */
  const [porConfirmar, setPorConfirmar] = useState(false);
  /** Segundos que faltan para poder reenviar el correo de confirmación (0 = ya se puede). */
  const [esperaReenvio, setEsperaReenvio] = useState(0);
  useEffect(() => {
    if (esperaReenvio <= 0) return;
    const t = setTimeout(() => setEsperaReenvio((n) => Math.max(0, n - 1)), 1000);
    return () => clearTimeout(t);
  }, [esperaReenvio]);
  /** Igual para el enlace de recuperar la contraseña: se muestra cuánto falta para pedir otro. */
  const [esperaRecuperar, setEsperaRecuperar] = useState(0);
  /** A qué correo se pidió el último enlace y si salió: la espera y "Pedir otro enlace" son de ese correo. */
  const [pedidoRecuperar, setPedidoRecuperar] = useState<{ correo: string; enviado: boolean } | null>(null);
  useEffect(() => {
    if (esperaRecuperar <= 0) return;
    const t = setTimeout(() => setEsperaRecuperar((n) => Math.max(0, n - 1)), 1000);
    return () => clearTimeout(t);
  }, [esperaRecuperar]);
  const normalizarCorreo = (c: string) => c.trim().toLowerCase();
  const esMismoPedido = pedidoRecuperar?.correo === normalizarCorreo(correo);
  const esperaVisible = esMismoPedido ? esperaRecuperar : 0;
  const yaPidioEnlace = esMismoPedido && pedidoRecuperar!.enviado;
  const reenviar = async () => {
    // Un minuto entre envíos: Supabase limita los correos y así no se gasta el cupo con toques repetidos.
    setEsperaReenvio(60);
    await ejecutar('reenviar', () => reenviarConfirmacion(correo), `Te volvimos a mandar el correo a ${correo.trim()}. Abrí el enlace desde este celular. Revisá también la carpeta de spam.`);
  };
  // Otro correo: lo de confirmar era para el anterior.
  useEffect(() => {
    setPorConfirmar(false);
    setError((e) => (e === CORREO_SIN_CONFIRMAR ? null : e));
  }, [correo]);
  const [proveedores, setProveedores] = useState<Proveedor[]>(['google']);
  // Solo se nombran las cuentas que de verdad tienen botón (Microsoft está pendiente).
  const conOtras = proveedores.map((p) => NOMBRE_PROVEEDOR[p]).join(' o ');

  useEffect(() => {
    let activo = true;
    proveedoresDisponibles().then((p) => activo && setProveedores(p));
    return () => {
      activo = false;
    };
  }, []);

  /** Cuenta los fallos reales (no el tecleo): hace sacudir el formulario. */
  const [intentosError, setIntentosError] = useState(0);

  const ejecutar = async (clave: string, accion: () => Promise<string | null>, exito?: string) => {
    setCargando(clave);
    setError(null);
    setInfo(null);
    const e = await accion().catch(() => 'No se pudo completar. Probá de nuevo.');
    setCargando(null);
    if (e) {
      setError(e);
      setIntentosError((n) => n + 1);
    } else if (exito) setInfo(exito);
  };

  const cambiarModo = (m: ModoAcceso) => {
    if (m === modo || saliendo) return;
    if (m === 'portada' && modo !== 'portada' && !movimientoReducido()) setSaliendo(modo);
    if (!reducido && modo !== 'portada' && m !== 'portada') {
      cambio.setValue(0);
      Animated.timing(cambio, { toValue: 1, duration: 460, easing: Easing.out(Easing.cubic), useNativeDriver: nativo }).start();
    } else cambio.setValue(1);
    Keyboard.dismiss();
    scroll.current?.scrollTo({ y: 0, animated: false });
    if (m === 'entrar' || m === 'registro') setOrigen(m);
    setModo(m);
    setIntentosError(0);
    setError(null);
    setInfo(null);
    setPorConfirmar(false);
    setVerClave(false);
    // Las contraseñas no pasan de un formulario a otro (registro ↔ ingreso).
    setClave('');
    setRepetida('');
  };

  // Botón Atrás de Android: vuelve a la pantalla anterior del acceso en vez de cerrar la app.
  // Solo mientras el acceso está a la vista: con la política o los términos abiertos encima,
  // Atrás los cierra a ellos y no cambia el formulario que quedó debajo.
  useFocusEffect(
    useCallback(() => {
      if (modo === 'portada') return;
      const destino: ModoAcceso = modo === 'recuperar' ? 'entrar' : 'portada';
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        cambiarModo(destino);
        return true;
      });
      return () => sub.remove();
      // cambiarModo cambia en cada dibujo; lo que importa es el modo actual.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [modo]),
  );

  const problema = problemaRegistro({ nombre, apellido, correoOk: correoValido(correo), clave, repetida }, CLAVE_MINIMA);
  // La diferencia entre las dos contraseñas ya se avisa debajo del campo.
  const noCoinciden = !!repetida && repetida !== clave;

  const crearCuenta = async () => {
    if (problema) {
      setIntentosError((n) => n + 1);
      return setError(noCoinciden ? null : problema);
    }
    setCargando('correo');
    setError(null);
    setInfo(null);
    const completo = `${nombre.trim()} ${apellido.trim()}`;
    const r = await registrarseConCorreo(correo, clave, completo).catch(() => ({ error: 'No se pudo crear la cuenta. Probá de nuevo.' }));
    setCargando(null);
    if ('error' in r) {
      setIntentosError((n) => n + 1);
      return setError(r.error);
    }
    // 'adentro': la sesión ya cambió y la app pasa sola a la pantalla principal.
    if (r.resultado === 'confirmar') {
      setPorConfirmar(true);
      setInfo(`¡Listo! Te mandamos un correo a ${correo.trim()}. Abrí el enlace desde este celular para entrar. Revisá también la carpeta de spam.`);
    }
    if (r.resultado === 'ya-existe') {
      cambiarModo('entrar');
      setClave('');
      setRepetida('');
      setInfo(`Ese correo ya tiene una cuenta. Iniciá sesión con tu contraseña${conOtras ? `, o con ${conOtras} si la creaste así` : ''}.`);
    }
  };

  const ocupado = cargando != null;
  const avisoConfig = !supabaseConfigurado && <Mensaje texto="Falta configurar Supabase. Copiá .env.example a .env y completá la URL y la clave pública." />;

  const formulario = (m: Exclude<ModoAcceso, 'portada'>) => {
    /** Google y Microsoft, debajo del formulario. */
    const otrasCuentas = proveedores.length === 0 ? null : (
      <>
        <View style={est.separador}>
          <View style={est.linea} />
          <Text style={[s.filaDetalle, { color: colores.marinoOscuro }]}>o</Text>
          <View style={est.linea} />
        </View>
        {proveedores.map((p) => (
          <BotonProveedor key={p} proveedor={p} cargando={cargando === p} deshabilitado={ocupado} onPress={() => ejecutar(p, ENTRAR_CON[p])} />
        ))}
      </>
    );

    const ojo = (
      <Pressable onPress={() => setVerClave((v) => !v)} accessibilityRole="button" accessibilityLabel={verClave ? 'Ocultar contraseña' : 'Mostrar contraseña'} style={est.ojo} hitSlop={8}>
        <Ionicons name={verClave ? 'eye-off-outline' : 'eye-outline'} size={20} color={colores.textoSuave} />
      </Pressable>
    );

    const campoCorreo = (
      <Campo etiqueta="Correo" value={correo} onChangeText={setCorreo} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" placeholder="nombre@ejemplo.com" />
    );

    // Recién creada sin confirmar, o "Confirmá tu correo" al entrar: se ofrece mandar el correo de nuevo.
    const ofrecerReenvio = correoValido(correo) && (porConfirmar || error === CORREO_SIN_CONFIRMAR);
    const mensajes = (
      <>
        {/* Correo para confirmar cuenta: el sobre entra con resorte, como en la referencia. */}
        {info && porConfirmar && (
          <Resorte estilo={{ alignItems: 'center', marginVertical: espacio.m }}>
            <Svg width={92} height={72} viewBox="0 0 92 72">
              <Path fill={azul} d="M4 30L46 2L88 30V68H4Z" />
              <Path fill="#D0EFFF" d="M14 14H78V60H14Z" />
              <Path stroke={azul} strokeWidth={3} fill="none" d="M35 28L43 36L57 21" />
              <Path fill="#8FD0F3" d="M4 30L46 52L88 30V68H4Z" />
              <Path fill="#1A7BB8" d="M4 68L46 44L88 68Z" />
            </Svg>
          </Resorte>
        )}
        <Mensaje texto={error} />
        <Mensaje texto={info} tipo="exito" />
        {ofrecerReenvio && (
          <Boton
            texto={esperaReenvio > 0 ? `Reenviar el correo (en ${esperaReenvio} s)` : 'Reenviar el correo de confirmación'}
            variante="fantasma"
            compacto
            icono="mail-outline"
            cargando={cargando === 'reenviar'}
            deshabilitado={esperaReenvio > 0 || (cargando != null && cargando !== 'reenviar')}
            onPress={reenviar}
          />
        )}
      </>
    );

    let cuerpo: ReactNode;

    if (m === 'recuperar') {

      cuerpo = (
        <>
          {correo.trim() !== '' && !correoValido(correo) && (
            <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>Escribí tu correo completo, por ejemplo nombre@gmail.com.</Text>
          )}
          <EnviarEnlace
            enviado={yaPidioEnlace}
            espera={esperaVisible}
            ocupado={cargando === 'recuperar'}
            valido={correoValido(correo)}
            onPress={() => {
              // Supabase deja pedir otro enlace al mismo correo recién al minuto: se muestra la cuenta regresiva.
              const pedido = normalizarCorreo(correo);
              setPedidoRecuperar({ correo: pedido, enviado: false });
              setEsperaRecuperar(60);
              ejecutar(
                'recuperar',
                async () => {
                  let e: string | null;
                  try {
                    e = await pedirRecuperarClave(correo);
                  } catch (err) {
                    setEsperaRecuperar(0);
                    throw err;
                  }
                  // Si falló por otra cosa (por ejemplo, sin conexión) se puede reintentar enseguida.
                  if (e && !e.startsWith('Ya pediste un correo')) setEsperaRecuperar(0);
                  // "Pedir otro enlace" solo después de un envío que salió, y para ese mismo correo.
                  else setPedidoRecuperar((p) => (p?.correo === pedido ? { correo: pedido, enviado: true } : p));
                  return e;
                },
                `Si existe una cuenta con ${correo.trim()}, te mandamos un correo con el enlace. Abrilo desde este mismo celular: en otro dispositivo no sirve. Si no aparece en unos minutos, revisá la carpeta de spam o pedí otro cuando termine la espera.`,
              );
            }}
          />
          {conOtras ? <Text style={[s.filaDetalle, { marginTop: espacio.m, color: colores.marinoOscuro }]}>Si entrás con {conOtras}, recuperá tu contraseña desde esa cuenta.</Text> : null}
          {mensajes}
          {WEB_ESTUDIANTES && yaPidioEnlace && (
            <PegarCodigo onCodigo={(code, flujo) => router.push({ pathname: '/auth/restablecer', params: { code, ...(flujo ? { sb_flow_id: flujo } : {}) } })} />
          )}
        </>
      );
    } else if (m === 'entrar') {

      cuerpo = (
        <>
          <Boton
            estilo={est.primario}
            texto="Entrar"
            cargando={cargando === 'correo'}
            deshabilitado={!correoValido(correo) || !clave || ocupado}
            onPress={() => {
              Keyboard.dismiss();
              void ejecutar('correo', () => entrarConCorreo(correo, clave));
            }}
          />
          <Boton texto="¿Olvidaste tu contraseña?" variante="fantasma" compacto estilo={{ alignSelf: 'flex-end', marginTop: espacio.s }} onPress={() => cambiarModo('recuperar')} />
          {mensajes}
          {otrasCuentas}
          {conOtras ? (
            <Text style={[s.filaDetalle, { color: colores.marinoOscuro, marginTop: espacio.m, textAlign: 'center' }]}>
              Al continuar por primera vez con {conOtras}, creás tu cuenta y aceptás los términos y la política de privacidad.
            </Text>
          ) : null}
        </>
      );
    } else {

      cuerpo = (
        <>
          {/* Activo aunque falten datos: al tocarlo dice qué falta. */}
          <Boton texto="Crear cuenta" estilo={est.primario} cargando={cargando === 'correo'} deshabilitado={ocupado} onPress={crearCuenta} />
          {mensajes}
          {otrasCuentas}
        </>
      );
    }

    return (
      <View>
        <Sacudir disparo={intentosError}>
          <Desplegar abierto={m === 'registro'}>
            <View style={{ flexDirection: 'row', gap: espacio.m }}>
              <Campo estilo={{ flex: 1 }} etiqueta="Nombre" value={nombre} onChangeText={setNombre} autoComplete="given-name" textContentType="givenName" autoCapitalize="words" />
              <Campo estilo={{ flex: 1 }} etiqueta="Apellido" value={apellido} onChangeText={setApellido} autoComplete="family-name" textContentType="familyName" autoCapitalize="words" />
            </View>
          </Desplegar>
          {campoCorreo}
          <Desplegar abierto={m !== 'recuperar'}>
            <View>
              <Campo etiqueta="Contraseña" value={clave} onChangeText={setClave} secureTextEntry={!verClave}
                autoComplete={m === 'registro' ? 'new-password' : 'current-password'}
                textContentType={m === 'registro' ? 'newPassword' : 'password'}
                ayuda={m === 'registro' ? `Mínimo ${CLAVE_MINIMA} caracteres.` : undefined} />
              {ojo}
            </View>
          </Desplegar>
          <Desplegar abierto={m === 'registro'}>
            <Campo
              etiqueta="Verificar contraseña"
              value={repetida}
              onChangeText={setRepetida}
              secureTextEntry={!verClave}
              autoComplete="new-password"
              textContentType="newPassword"
              ayuda={noCoinciden ? 'Las dos contraseñas no coinciden.' : undefined}
            />
            <Text style={[s.filaDetalle, { color: colores.marinoOscuro, marginBottom: espacio.s }]}>
              Al crear tu cuenta aceptás los Términos y condiciones y la Política de privacidad. Los podés leer abajo.
            </Text>
          </Desplegar>
          <Desplegar abierto={m === 'recuperar'}>
            <Text style={est.ayuda}>Te enviamos un enlace para cambiar tu contraseña.</Text>
          </Desplegar>
          {ES_COMPUTADORA && m !== 'recuperar' && <MantenerSesion />}
          <Aparecer key={m} retraso={90} distancia={16}>{cuerpo}</Aparecer>
        </Sacudir>
        {m !== 'recuperar' && (
          <Pressable accessibilityRole="button" disabled={ocupado} style={est.alternar}
            onPress={() => cambiarModo(m === 'entrar' ? 'registro' : 'entrar')}>
            <Text style={est.enlace}>{m === 'entrar' ? 'Crear cuenta' : 'Ya tengo cuenta - Iniciar sesión'}</Text>
          </Pressable>
        )}
      </View>
    );
  };

  const formularioVisible = modo === 'portada' ? saliendo : modo;
  const tramo = (valor: Animated.Value, inputRange: number[], outputRange: number[]) =>
    valor.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });
  const piso = alturaPortada - 119 - extra * .25;
  const logoY = Math.max(77, piso / 2 - 62);
  const centro = alto / 2 - insets.top;
  const llegada = tramo(entrada, [0, .88, 1], [centro - 76 - logoY, -3, 0]);
  const subir = tramo(avance, [0, 1], [0, 62 - logoY]);
  const bienvenida = tramo(avance, [0, .32], [1, 0]);
  const tamFrase = Math.min(25, ancho * .066);
  const altoFrase = Math.ceil(tamFrase * 1.45);
  const revelar = tramo(avance, [0.45, 0.95], [0, 1]);
  const anchoBoton = Math.max(1, Math.min(460, ancho - 48));
  const altoBoton = Math.max(56, fontScale * 32);
  const azulCEQ = '#1A7BB8';

  // Las dos etiquetas conservan su identidad. La que se elige se desprende
  // de su fondo y sube al título. Su fondo se afina hasta subrayarla.
  const accion = (destino: 'entrar' | 'registro') => {
    const principal = destino === 'entrar';
    const elegida = origen === destino;
    const y = alturaPortada + (principal ? 0 : altoBoton + 13);
    const transformacion = elegida ? avance : null;
    const levantar = (offset: number) => transformacion
      ? tramo(transformacion, [0, 1], [0, altoTitulo + offset - y - altoBoton / 2])
      : tramo(avance, [0, 0.4], [0, principal ? -28 : 32]);
    const anchoInicial = principal ? 114 / anchoBoton : 0.92;
    const altoInicial = principal ? 4 / altoBoton : 0.05;
    const inicioY = principal ? centro + 108 - y - altoBoton / 2 : -altoBoton - 13;
    const entradaBoton = tramo(entrada, principal ? [0, 0.72, 1] : [0.48, 0.86, 1], [inicioY, 5, 0]);
    const texto = principal ? 'Iniciar sesión' : 'Crear cuenta';
    const ocultar = !elegida || formularioVisible === 'recuperar';
    const opacidad = ocultar ? tramo(avance, [0, 0.16], [1, 0]) : 1;
    const estirar = (destinoFinal: number) => transformacion
      ? tramo(transformacion, [0, 0.22, 1], [1, 1.035, destinoFinal]) : 1;
    const color = principal ? azulCEQ : '#DCEFFC';
    const escalaTexto = Math.max(1, Math.min(1.76, (ancho - 52) / (125 * fontScale)));
    return (
      <Animated.View key={destino} pointerEvents={enPortada ? 'auto' : 'none'}
        accessibilityElementsHidden={!enPortada && ocultar}
        importantForAccessibility={!enPortada && ocultar ? 'no-hide-descendants' : 'auto'}
        style={{ position: 'absolute', top: insets.top + y, alignSelf: 'center', width: anchoBoton,
          height: altoBoton, opacity: Animated.multiply(opacidad, tramo(cambio,[0,.6],[.1,1])), transform: [{translateY: tramo(cambio,[0,1],[12,0])}] }}>
        <Pressable accessibilityLabel={texto} accessible={enPortada} accessibilityRole={enPortada ? 'button' : undefined}
          disabled={!enPortada || !!saliendo} onPress={() => cambiarModo(destino)} style={est.accion}>
          <Animated.View style={{ position: 'absolute', width: '100%', height: '100%', backgroundColor: color,
            borderRadius: 28, opacity: principal ? 1 : tramo(entrada, [0.46, 0.78], [0, 1]),
            transform: [
              { translateY: Animated.add(entradaBoton, levantar(29)) },
              { scaleX: Animated.multiply(tramo(entrada, [0.12, 0.72, 1], [anchoInicial, 1.02, 1]), Animated.multiply(estirar(78 / anchoBoton), tramo(cambio,[0,.72,1],[.32,1.1,1]))) },
              { scaleY: Animated.multiply(tramo(entrada, [0.4, 0.82, 1], [altoInicial, 1.05, 1]), estirar(4 / altoBoton)) },
            ] }} />
          <Animated.View style={{ opacity: tramo(entrada, principal ? [0.52, 0.92] : [0.65, 1], [0, 1]),
            transform: [{ translateY: levantar(0) }, { scale: transformacion
              ? tramo(transformacion, [0, 0.14, 1], [1, 0.96, escalaTexto]) : 1 }] }}>
            <Animated.Text accessibilityRole={enPortada ? undefined : 'header'} style={[est.etiqueta, {
              color: principal ? '#FFFFFF' : colores.marinoOscuro,
              opacity: principal && transformacion ? tramo(transformacion, [0.12, 0.38], [1, 0]) : 1,
            }]}>{texto}</Animated.Text>
            {principal && <Animated.Text accessible={false} importantForAccessibility="no" aria-hidden
              style={[est.etiqueta, { position: 'absolute', color: colores.marinoOscuro, opacity: transformacion
                ? tramo(transformacion, [0.12, 0.38], [0, 1]) : 0 }]}>{texto}</Animated.Text>}
          </Animated.View>
        </Pressable>
      </Animated.View>
    );
  };

  return (
    <EvitaTeclado estilo={{ backgroundColor: cieloCEQ }}>
      <ScrollView ref={scroll} bounces={false} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top, minHeight: enPortada ? insets.top + alturaPortada + altoBoton * 2 + 120 + altoAyuda + insets.bottom : undefined }}>
        <Animated.View pointerEvents="none" style={{ position: 'absolute', top: insets.top + logoY - 50,
          width: '100%', alignItems: 'center', transform: [{ translateY: Animated.add(llegada, subir) },
            { scale: Animated.multiply(tramo(entrada, [0, .8, 1], [1.15, piso > 380 ? 1.48 : 1.16, piso > 380 ? 1.42 : 1.12]),
              tramo(avance,[0,1],[1, .59 / (piso > 380 ? 1.42 : 1.12)])) }] }}>
          <Emblema />
        </Animated.View>
        <Animated.View pointerEvents="none" accessibilityElementsHidden={!enPortada}
          importantForAccessibility={enPortada ? 'auto' : 'no-hide-descendants'}
          style={{ position: 'absolute', top: insets.top + logoY + 76, width: '100%', opacity: bienvenida,
            transform: [{ translateY: Animated.add(llegada, Animated.add(tramo(entrada, [0,1], [0,piso > 380 ? 14 : 0]),
              tramo(avance, [0,.45], [0,-100]))) }, { scale: tramo(avance,[0,.45],[1,.65]) }] }}>
          <Marca />
          <Animated.Text maxFontSizeMultiplier={1.15} style={[est.nombre, { opacity: tramo(entrada, [.35,.85], [0,1]),
            transform: [{ translateY: tramo(entrada, [.35,1], [-14,0]) }] }]}>Centro de Estudiantes de Química</Animated.Text>
        </Animated.View>
        <Animated.View pointerEvents={enPortada ? 'none' : 'auto'} accessibilityElementsHidden={enPortada}
          importantForAccessibility={enPortada ? 'no-hide-descendants' : 'auto'} style={[est.hoja, {
          marginTop: altoFormulario, minHeight: Math.max(alto - altoFormulario - insets.top, 160),

          transform: [{ translateY: Animated.add(
            tramo(entrada, [0,.85,1], [alto-insets.top-piso,-3,0]),
            tramo(avance, [0, .13, .82, 1], [piso-altoFormulario-2, piso-altoFormulario+1, -4, 0])
          ) }],
        }]}>
          {(enPortada || saliendo) && <Animated.View accessible accessibilityLabel="Tu vida académica en la FCQ, en un solo lugar"
            style={{ position: 'absolute', top: 28, left: 0, right: 0,
              opacity: Animated.multiply(tramo(entrada,[.48,.9],[0,1]), bienvenida) }}>
            <View style={{ height: altoFrase, overflow: 'hidden' }}>
              <Animated.View style={{ height: altoFrase * 3, flexShrink: 0, transform: [{ translateY: tramo(frase,[0,2],[0,-2*altoFrase]) }] }}>
                {['Tu agenda', 'Tus materias', 'Tu vida académica en la FCQ'].map(t =>
                  <Text key={t} allowFontScaling={false} style={[est.lema, {height: altoFrase, lineHeight: altoFrase,
                    fontSize: tamFrase, letterSpacing: -.85}]}>{t}</Text>)}
              </Animated.View>
            </View>
            <Text maxFontSizeMultiplier={1.25} style={est.remate}>en un solo lugar.</Text>
          </Animated.View>}
          {formularioVisible && (
            <Animated.View style={{ width: '100%', maxWidth: 460, alignSelf: 'center', opacity: revelar,
              paddingBottom: insets.bottom + 14, transform: [{ translateY: tramo(avance, [0.5, 1], [60, 0]) }] }}>
              {avisoConfig}
              {formulario(formularioVisible)}
              <EnlacesLegales />
            </Animated.View>
          )}
        </Animated.View>
        {enPortada && <Animated.View style={{ position: 'absolute', top: insets.top + alturaPortada + altoBoton * 2 + 24,
          width: '100%', paddingHorizontal: 16, opacity: Animated.multiply(tramo(entrada, [0.74, 1], [0, 1]), tramo(avance,[0,0.3],[1,0])) }}>
          {avisoConfig}
          <AyudaDelIphone />
          <EnlacesLegales />
        </Animated.View>}
        {accion('entrar')}
        {accion('registro')}
        {!enPortada && <Animated.View style={{ position: 'absolute', top: insets.top + 40, left: 15, opacity: revelar }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Volver" disabled={ocupado}
            onPress={() => cambiarModo(modo === 'recuperar' ? 'entrar' : 'portada')} style={est.volver}>
            <Ionicons name="chevron-back" size={22} color={colores.marinoOscuro} />
            <Text style={est.atras}>Volver</Text>
          </Pressable>
        </Animated.View>}
        {modo === 'recuperar' && <View style={{ position: 'absolute', top: insets.top + altoTitulo - 19, width: '100%' }}>
          <Aparecer distancia={12}><Text style={est.titulo} accessibilityRole="header">Recuperá tu acceso</Text></Aparecer>
        </View>}
      </ScrollView>
    </EvitaTeclado>
  );
}

const est = crearEstilos(() => ({
  accion: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  etiqueta: { fontFamily: fuentes.bold, fontSize: 17, textAlign: 'center' },
  nombre: { color: colores.marinoOscuro, fontFamily: fuentes.semibold, fontSize: 15, textAlign: 'center', marginTop: 3 },
  titulo: { color: colores.marinoOscuro, fontSize: 28, fontFamily: fuentes.bold, letterSpacing: -1, textAlign: 'center' },
  lema: { color: '#0F5F94', fontFamily: fuentes.bold, textAlign: 'center' },
  remate: { color: '#346D90', fontSize: 18, lineHeight: 26, fontFamily: fuentes.regular, textAlign: 'center' },
  ayuda: { marginBottom: 18, color: colores.marinoOscuro, fontFamily: fuentes.regular, fontSize: 15 },
  volver: { flexDirection: 'row', gap: 2, alignItems: 'center', minHeight: 44 },
  atras: { fontSize: 14, fontFamily: fuentes.semibold, color: colores.marinoOscuro },
  hoja: { flexGrow: 1, backgroundColor: '#F9FDFF', borderTopLeftRadius: 38, borderTopRightRadius: 38, paddingHorizontal: 24, paddingTop: 30 },
  primario: { backgroundColor: '#1A7BB8', borderRadius: 18, minHeight: 55 },
  alternar: { minHeight: 44, justifyContent: 'center', marginTop: 10 },
  enlace: { color: colores.marinoOscuro, fontFamily: fuentes.semibold, fontSize: 15, textAlign: 'center' },
  separador: { flexDirection: 'row', alignItems: 'center', gap: espacio.m, marginVertical: espacio.l },
  mantener: { flexDirection: 'row', alignItems: 'center', gap: espacio.s, minHeight: 44 },
  linea: { flex: 1, height: 1, backgroundColor: colores.regla },
  ojo: { position: 'absolute', right: 14, top: 38 },
}));
