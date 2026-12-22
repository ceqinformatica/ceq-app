import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, BackHandler, Easing, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BotonProveedor } from '../components/BotonProveedor';
import { EnlacesLegales } from '../components/EnlacesLegales';
import { Aparecer, movimientoReducido } from '../components/movimiento';
import { Flota, Resorte, Sacudir } from '../components/AnimacionesAcceso';
import { FondoBurbujas } from '../components/FondoBurbujas';
import { LogoAcceso } from '../components/LogoAcceso';
import { Boton, Campo, EvitaTeclado, Mensaje, s, useBarraEstado } from '../components/ui';
import { NOMBRE_PROVEEDOR, problemaRegistro, type ModoAcceso, type Proveedor } from '../lib/acceso';
import { entrarConCorreo, entrarConGoogle, entrarConMicrosoft, pedirRecuperarClave, proveedoresDisponibles, reenviarConfirmacion, registrarseConCorreo } from '../lib/auth';
import { CORREO_SIN_CONFIRMAR } from '../lib/errores-acceso';
import { CLAVE_MINIMA, correoValido } from '../lib/recuperacion';
import { supabaseConfigurado } from '../lib/supabase';
import { colores, crearEstilos, espacio, fondos, fuentes } from '../tema';
import { useTema } from '../context/TemaProvider';

const ENTRAR_CON: Record<Proveedor, () => Promise<string | null>> = { google: entrarConGoogle, microsoft: entrarConMicrosoft };

/** Orden de las pantallas: avanzar desliza hacia arriba, volver desliza hacia abajo. */
const NIVEL: Record<ModoAcceso, number> = { portada: 0, entrar: 1, registro: 1, recuperar: 2 };

/**
 * Acceso. Siempre empieza en la portada (Iniciar sesión / Crear cuenta). Al
 * elegir, la portada sube y el formulario entra desde abajo, como una sola
 * hoja que se desliza. En cada formulario, abajo, las cuentas habilitadas (Google; Microsoft si se activa).
 */
export default function Login() {
  useTema();
  // Íconos claros: arriba hay una cabecera azul con ondas.
  useBarraEstado('light');
  const insets = useSafeAreaInsets();
  const [modo, setModo] = useState<ModoAcceso>('portada');
  // Último formulario abierto: la hoja sigue mostrándolo mientras baja al volver a la portada.
  const [modoForm, setModoForm] = useState<Exclude<ModoAcceso, 'portada'>>('entrar');
  // 0 = portada, 1 = hoja del formulario arriba. Mueve el logo, la portada y la hoja a la vez.
  const progreso = useRef(new Animated.Value(0)).current;
  // true mientras la hoja sube o baja: un segundo toque no corta la animación a la mitad.
  const animando = useRef(false);
  const { height: alto } = useWindowDimensions();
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
    if (m === modo || animando.current) return;
    Keyboard.dismiss();
    const destino = m === 'portada' ? 0 : 1;
    if (m !== 'portada') setModoForm(m);
    // Solo se anima al subir o bajar la hoja; entre formularios (entrar, crear, recuperar) se cambia el contenido.
    if ((modo === 'portada') !== (m === 'portada')) {
      if (movimientoReducido()) {
        progreso.setValue(destino);
      } else {
        animando.current = true;
        Animated.timing(progreso, {
          toValue: destino,
          duration: 600,
          easing: Easing.bezier(0.32, 0.72, 0, 1),
          useNativeDriver: Platform.OS !== 'web',
        }).start(() => {
          animando.current = false;
        });
      }
    }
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

  const partesFormulario = (m: Exclude<ModoAcceso, 'portada'>) => {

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
      {/* Correo enviado (confirmar cuenta o recuperar): el sobre entra con resorte, como en la referencia. */}
      {info && (porConfirmar || (m === 'recuperar' && yaPidioEnlace)) && (
        <Resorte estilo={{ alignItems: 'center', marginVertical: espacio.m }}>
          <View style={est.sobre}>
            <Ionicons name="mail-open-outline" size={34} color={colores.marino} />
          </View>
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

  let titulo: string;
  let sub: string;
  let volverA: ModoAcceso;
  let cuerpo: ReactNode;

  if (m === 'recuperar') {
    titulo = 'Recuperá tu contraseña';
    sub = 'Te enviaremos un enlace al correo de tu cuenta.';
    volverA = 'entrar';
    cuerpo = (
      <>
        {campoCorreo}
        {correo.trim() !== '' && !correoValido(correo) && (
          <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>Escribí tu correo completo, por ejemplo nombre@gmail.com.</Text>
        )}
        <Boton
          texto={esperaVisible > 0 ? `Pedir otro enlace (en ${esperaVisible} s)` : yaPidioEnlace ? 'Pedir otro enlace' : 'Enviar enlace'}
          etiquetaLector={esperaVisible > 0 || yaPidioEnlace ? 'Pedir otro enlace' : 'Enviar enlace'}
          icono="send-outline"
          cargando={cargando === 'recuperar'}
          deshabilitado={!correoValido(correo) || esperaVisible > 0}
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
      </>
    );
  } else if (m === 'entrar') {
    titulo = 'Iniciar sesión';
    sub = 'Tu malla, tus firmas y tu agenda en la FCQ.';
    volverA = 'portada';
    cuerpo = (
      <>
        {campoCorreo}
        <View>
          <Campo etiqueta="Contraseña" value={clave} onChangeText={setClave} secureTextEntry={!verClave} autoComplete="current-password" textContentType="password" />
          {ojo}
        </View>
        <Boton
          texto="Entrar"
          cargando={cargando === 'correo'}
          deshabilitado={!correoValido(correo) || !clave || ocupado}
          onPress={() => ejecutar('correo', () => entrarConCorreo(correo, clave))}
        />
        <Boton texto="¿Olvidaste tu contraseña?" icono="key-outline" variante="suave" compacto estilo={{ alignSelf: 'center', marginTop: espacio.m }} onPress={() => cambiarModo('recuperar')} />
        {mensajes}
        {otrasCuentas}
        {conOtras ? (
          <Text style={[s.filaDetalle, { color: colores.marinoOscuro, marginTop: espacio.m, textAlign: 'center' }]}>
            Si es tu primera vez con {conOtras}, al continuar se crea tu cuenta y aceptás los Términos y condiciones y la Política de privacidad. Los podés leer abajo.
          </Text>
        ) : null}
      </>
    );
  } else {
    titulo = 'Creá tu cuenta';
    sub = 'Te mandamos un correo para confirmar tu cuenta.';
    volverA = 'portada';
    cuerpo = (
      <>
        <View style={{ flexDirection: 'row', gap: espacio.m }}>
          <Campo estilo={{ flex: 1 }} etiqueta="Nombre" value={nombre} onChangeText={setNombre} autoComplete="given-name" textContentType="givenName" autoCapitalize="words" />
          <Campo estilo={{ flex: 1 }} etiqueta="Apellido" value={apellido} onChangeText={setApellido} autoComplete="family-name" textContentType="familyName" autoCapitalize="words" />
        </View>
        {campoCorreo}
        <View>
          <Campo
            etiqueta="Contraseña"
            value={clave}
            onChangeText={setClave}
            secureTextEntry={!verClave}
            autoComplete="new-password"
            textContentType="newPassword"
            ayuda={`Mínimo ${CLAVE_MINIMA} caracteres.`}
          />
          {ojo}
        </View>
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
        {/* Activo aunque falten datos: al tocarlo dice qué falta. */}
        <Boton texto="Crear cuenta" cargando={cargando === 'correo'} deshabilitado={ocupado} onPress={crearCuenta} />
        {mensajes}
        {otrasCuentas}
      </>
    );
  }

  return { titulo, sub, volverA, cuerpo };
  };

  const { titulo, sub, volverA, cuerpo } = partesFormulario(modoForm);
  const enHoja = modo !== 'portada';
  const TAM_LOGO = 128;
  const logoTop = insets.top + alto * 0.13;
  const limite = { extrapolate: 'clamp' as const };
  const logoY = progreso.interpolate({ inputRange: [0, 1], outputRange: [0, -(alto * 0.13 + 22)], ...limite });
  const logoEscala = progreso.interpolate({ inputRange: [0, 1], outputRange: [1, 0.46], ...limite });
  const portadaOpacidad = progreso.interpolate({ inputRange: [0, 0.5], outputRange: [1, 0], ...limite });
  const portadaY = progreso.interpolate({ inputRange: [0, 1], outputRange: [0, -36], ...limite });
  const hojaY = progreso.interpolate({ inputRange: [0, 1], outputRange: [alto, 0], ...limite });

  return (
    <EvitaTeclado estilo={{ backgroundColor: '#A8DAF5' }}>
      <View style={{ flex: 1, overflow: 'hidden' }}>
        <FondoBurbujas />

        {/* Portada: título y botones. Se desvanece cuando sube la hoja. */}
        <Animated.View
          aria-hidden={enHoja}
          importantForAccessibility={enHoja ? 'no-hide-descendants' : 'auto'}
          accessibilityElementsHidden={enHoja}
          style={[StyleSheet.absoluteFill, { opacity: portadaOpacidad, transform: [{ translateY: portadaY }], pointerEvents: enHoja ? 'none' : 'auto' }]}
        >
          <ScrollView contentContainerStyle={{ flexGrow: 1, paddingTop: logoTop + TAM_LOGO + espacio.m, paddingHorizontal: espacio.xl, paddingBottom: insets.bottom + espacio.xl }} bounces={false}>
            <View style={{ alignItems: 'center' }}>
              <Aparecer retraso={140} distancia={14}><Text style={est.marca} accessibilityRole="header">Portal CEQ</Text></Aparecer>
              <Aparecer retraso={230} distancia={14}><Text style={est.nombre}>Centro de Estudiantes de Química</Text></Aparecer>
              <Aparecer retraso={320} distancia={14}><Text style={est.lema}>Tu vida académica en la FCQ, en un solo lugar.</Text></Aparecer>
            </View>
            <View style={{ flexGrow: 1 }} />
            <View style={{ width: '100%', maxWidth: 440, alignSelf: 'center', gap: espacio.s, marginTop: espacio.xl }}>
              {avisoConfig}
              <Aparecer retraso={380} distancia={24}><Boton texto="Iniciar sesión" onPress={() => cambiarModo('entrar')} /></Aparecer>
              <Aparecer retraso={440} distancia={24}><Boton texto="Crear cuenta" variante="claro" onPress={() => cambiarModo('registro')} /></Aparecer>
              <Aparecer retraso={500} distancia={12}><EnlacesLegales /></Aparecer>
            </View>
          </ScrollView>
        </Animated.View>

        {/* Logo: grande en la portada; se achica y sube cuando aparece la hoja. */}
        <Animated.View
          pointerEvents="none"
          style={{ position: 'absolute', top: logoTop, left: 0, right: 0, alignItems: 'center', transform: [{ translateY: logoY }, { scale: logoEscala }] }}
        >
          <Resorte><Flota><LogoAcceso tamano={TAM_LOGO} /></Flota></Resorte>
        </Animated.View>

        {/* Hoja blanca con el formulario: sube desde abajo. */}
        <Animated.View
          aria-hidden={!enHoja}
          importantForAccessibility={enHoja ? 'auto' : 'no-hide-descendants'}
          accessibilityElementsHidden={!enHoja}
          style={[est.hoja, { top: insets.top + 78, transform: [{ translateY: hojaY }], pointerEvents: enHoja ? 'auto' : 'none' }]}
        >
          <ScrollView keyboardShouldPersistTaps="handled" bounces={false} contentContainerStyle={{ paddingHorizontal: espacio.xl, paddingTop: espacio.l, paddingBottom: insets.bottom + espacio.xl }}>
            <View style={{ width: '100%', maxWidth: 480, alignSelf: 'center' }}>
              <Pressable onPress={() => cambiarModo(volverA)} accessibilityRole="button" accessibilityLabel="Volver" hitSlop={10} style={{ alignSelf: 'flex-start', paddingVertical: espacio.xs }}>
                <Ionicons name="arrow-back" size={24} color={colores.marinoOscuro} />
              </Pressable>
              <View key={modoForm}>
                <Aparecer retraso={60} distancia={14}><Text style={est.titulo} accessibilityRole="header">{titulo}</Text></Aparecer>
                <Aparecer retraso={110} distancia={14}><Text style={est.sub}>{sub}</Text></Aparecer>
                <View style={{ height: espacio.l }} />
                {avisoConfig}
                <Aparecer retraso={140} distancia={24}>
                  <Sacudir disparo={intentosError}>{cuerpo}</Sacudir>
                </Aparecer>
              </View>
              <EnlacesLegales />
            </View>
          </ScrollView>
        </Animated.View>
      </View>
    </EvitaTeclado>
  );
}

const est = crearEstilos(() => ({
  marca: { fontFamily: fuentes.bold, fontSize: 38, color: '#0F5F94', letterSpacing: -0.8, textAlign: 'center' },
  nombre: { fontFamily: fuentes.semibold, fontSize: 15, color: '#1A6FA6', textAlign: 'center', marginTop: 2 },
  lema: { fontFamily: fuentes.regular, fontSize: 14, color: '#1A6FA6', marginTop: espacio.m, textAlign: 'center' },
  hoja: {
    position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: fondos.superficieBlanca,
    borderTopLeftRadius: 32, borderTopRightRadius: 32, overflow: 'hidden',
    shadowColor: '#0B4F7C', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: -6 }, elevation: 12,
  },
  titulo: { fontFamily: fuentes.bold, fontSize: 28, color: colores.marinoOscuro, letterSpacing: -0.6, marginTop: espacio.s },
  sub: { fontFamily: fuentes.regular, fontSize: 13.5, color: colores.marinoOscuro, marginTop: espacio.xs },
  sobre: { width: 72, height: 72, borderRadius: 36, backgroundColor: fondos.relleno, alignItems: 'center', justifyContent: 'center' },
  separador: { flexDirection: 'row', alignItems: 'center', gap: espacio.m, marginVertical: espacio.l },
  linea: { flex: 1, height: 1, backgroundColor: colores.regla },
  ojo: { position: 'absolute', right: 14, top: 38 },
}));
