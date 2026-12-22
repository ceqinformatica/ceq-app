import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, BackHandler, Easing, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BotonProveedor } from '../components/BotonProveedor';
import { EnlacesLegales } from '../components/EnlacesLegales';
import { Aparecer, movimientoReducido } from '../components/movimiento';
import { Flota, Resorte, Sacudir } from '../components/AnimacionesAcceso';
import { CELESTE_FCQ, CabeceraOndas } from '../components/CabeceraOndas';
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
  // Íconos claros: arriba hay una cabecera celeste con ondas.
  useBarraEstado('light');
  const insets = useSafeAreaInsets();
  const [modo, setModo] = useState<ModoAcceso>('portada');
  // Transición: la pantalla que se va y cuánto avanzó el deslizamiento (0 → 1).
  const [saliente, setSaliente] = useState<ModoAcceso | null>(null);
  const avance = useRef(new Animated.Value(1)).current;
  const sentido = useRef(1);
  // true mientras se desliza: un segundo toque no corta la animación a la mitad.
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
    if (movimientoReducido()) {
      setSaliente(null);
      avance.setValue(1);
    } else {
      sentido.current = NIVEL[m] >= NIVEL[modo] ? 1 : -1;
      animando.current = true;
      setSaliente(modo);
      avance.stopAnimation();
      avance.setValue(0);
      Animated.timing(avance, {
        toValue: 1,
        duration: 460,
        easing: Easing.bezier(0.4, 0, 0.2, 1),
        useNativeDriver: Platform.OS !== 'web',
      }).start(() => {
        animando.current = false;
        setSaliente(null);
      });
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

  const portada = () => (
      <View style={{ flex: 1, backgroundColor: fondos.superficieBlanca }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} bounces={false}>
          <CabeceraOndas alto={Math.max(340, alto * 0.5)}>
            <View style={[est.portada, { paddingTop: insets.top + espacio.xl }]}>
              <View style={{ alignItems: 'center' }}>
                <Resorte><Flota><View style={est.logoBlanco}><LogoAcceso tamano={84} /></View></Flota></Resorte>
                <Aparecer retraso={140} distancia={14}><Text style={est.marca} accessibilityRole="header">Portal CEQ</Text></Aparecer>
                <Aparecer retraso={230} distancia={14}><Text style={est.nombre}>Centro de Estudiantes de Química</Text></Aparecer>
              </View>
            </View>
          </CabeceraOndas>
          <View style={{ backgroundColor: fondos.superficieBlanca, flexGrow: 1 }}>
            <View style={[est.pie, { paddingBottom: insets.bottom + espacio.xl }]}>
              <View style={{ width: '100%', maxWidth: 440, alignSelf: 'center', gap: espacio.s }}>
                {avisoConfig}
                <Aparecer retraso={200} distancia={12}><Text style={est.lema}>Tu vida académica en la FCQ, en un solo lugar.</Text></Aparecer>
                <Aparecer retraso={260} distancia={20}><Boton texto="Iniciar sesión" onPress={() => cambiarModo('entrar')} /></Aparecer>
                <Aparecer retraso={320} distancia={20}><Boton texto="Crear cuenta" variante="secundario" onPress={() => cambiarModo('registro')} /></Aparecer>
                <Aparecer retraso={380} distancia={12}><EnlacesLegales /></Aparecer>
              </View>
            </View>
          </View>
        </ScrollView>
      </View>
  );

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

  return (
      // Cabecera celeste con ondas (como las grabaciones de referencia) y el formulario sobre blanco.
      <ScrollView style={{ flex: 1, backgroundColor: fondos.superficieBlanca }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" bounces={false}>
          <CabeceraOndas alto={insets.top + 210}>
            <View style={[est.cabecera, { paddingTop: insets.top + espacio.m }]}>
              <Pressable onPress={() => cambiarModo(volverA)} accessibilityRole="button" accessibilityLabel="Volver" hitSlop={10} style={{ alignSelf: 'flex-start', paddingVertical: espacio.xs }}>
                <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
              </Pressable>
              <Aparecer retraso={140} distancia={14}><Text style={est.titulo} accessibilityRole="header">{titulo}</Text></Aparecer>
              <Aparecer retraso={200} distancia={14}><Text style={est.sub}>{sub}</Text></Aparecer>
            </View>
          </CabeceraOndas>
          <View style={{ flexGrow: 1, backgroundColor: fondos.superficieBlanca }}>
            <View style={[est.cuerpo, { paddingBottom: insets.bottom + espacio.xl }]}>
              <View style={{ width: '100%', maxWidth: 480, alignSelf: 'center' }}>
                {avisoConfig}
                <Aparecer retraso={180} distancia={28}>
                  <Sacudir disparo={intentosError}>{cuerpo}</Sacudir>
                </Aparecer>
                <EnlacesLegales />
              </View>
            </View>
          </View>
      </ScrollView>
  );
  };

  const pantalla = (m: ModoAcceso) => (m === 'portada' ? portada() : formulario(m));
  const desplazamiento = (entra: boolean) =>
    avance.interpolate({ inputRange: [0, 1], outputRange: entra ? [sentido.current * alto, 0] : [0, -sentido.current * alto] });
  // Las dos pantallas van con su key: la que se va no se vuelve a montar al empezar a salir.
  const capas = saliente && saliente !== modo ? [saliente, modo] : [modo];

  return (
    <EvitaTeclado estilo={{ backgroundColor: fondos.superficieBlanca }}>
      <View style={{ flex: 1, overflow: 'hidden' }}>
        {/* Franja fija bajo la barra de estado: la cabecera celeste se va al desplazar y la hora clara no queda sobre blanco. */}
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: CELESTE_FCQ, zIndex: 5 }} />
        {capas.map((m) => {
          const entra = m === modo;
          return (
            <Animated.View
              key={m}
              aria-hidden={!entra}
              importantForAccessibility={entra ? 'auto' : 'no-hide-descendants'}
              accessibilityElementsHidden={!entra}
              style={[StyleSheet.absoluteFill, { pointerEvents: entra ? 'auto' : 'none' }, capas.length > 1 && { transform: [{ translateY: desplazamiento(entra) }] }]}
            >
              {pantalla(m)}
            </Animated.View>
          );
        })}
      </View>
    </EvitaTeclado>
  );
}

const est = crearEstilos(() => ({
  portada: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: espacio.xl, paddingBottom: 44 },
  sobre: { width: 72, height: 72, borderRadius: 36, backgroundColor: fondos.relleno, alignItems: 'center', justifyContent: 'center' },
  logoBlanco: { width: 112, height: 112, borderRadius: 56, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  marca: { fontFamily: fuentes.bold, fontSize: 38, color: '#FFFFFF', letterSpacing: -0.8, textAlign: 'center', marginTop: espacio.l },
  nombre: { fontFamily: fuentes.semibold, fontSize: 15, color: '#FFFFFF', textAlign: 'center', marginTop: 2 },
  lema: { fontFamily: fuentes.regular, fontSize: 14, color: colores.marinoOscuro, marginTop: espacio.l, textAlign: 'center' },
  pie: {
    flexGrow: 1, backgroundColor: fondos.superficieBlanca,
    paddingHorizontal: espacio.xl, paddingTop: espacio.l,
  },
  cabecera: { flexGrow: 1, paddingHorizontal: espacio.xl, paddingBottom: 44 },
  titulo: { fontFamily: fuentes.bold, fontSize: 28, color: '#FFFFFF', letterSpacing: -0.6, marginTop: espacio.s },
  sub: { fontFamily: fuentes.regular, fontSize: 13.5, color: '#FFFFFF', marginTop: espacio.xs },
  cuerpo: { flexGrow: 1, backgroundColor: fondos.superficieBlanca, paddingHorizontal: espacio.xl, paddingTop: espacio.s },
  separador: { flexDirection: 'row', alignItems: 'center', gap: espacio.m, marginVertical: espacio.l },
  linea: { flex: 1, height: 1, backgroundColor: colores.regla },
  ojo: { position: 'absolute', right: 14, top: 38 },
}));
